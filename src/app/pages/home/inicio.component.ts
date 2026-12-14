import { ArchidektService, MazoPopular } from 'src/app/core/services/data/archidekt.service';
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, from, of } from 'rxjs';
import { catchError, map, mergeMap, switchMap, toArray } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { AlbumInfo } from 'src/app/core/models/copia';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';

const API = 'https://api.scryfall.com';
const SIN_RAREZAS = '-is:funny -t:token -t:emblem game:paper';

interface Edicion { code: string; name: string; released_at: string; icon_svg_uri: string; set_type: string; digital: boolean; card_count: number; }

/** Portada pública: se explora sin cuenta. */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-inicio',
  templateUrl: './inicio.component.html',
  styleUrls: ['./inicio.component.css']
})
export class InicioComponent implements OnInit, OnDestroy {

  busquedaCartas = '';
  hoy = new Date();

  delDia: any = null;
  /** El atril muestra varias cartas que van rotando; delDia es la que está delante. */
  destacadas: any[] = [];
  actual = 0;
  pausado = false;
  /** Pausa pedida con el botón: dura hasta que se vuelva a pulsar. */
  detenido = false;
  private reloj: any = null;
  private readonly cada = 7000;
  edicion: Edicion | null = null;
  novedades: any[] = [];
  cotizadas: any[] = [];
  readonly formatosCaras = [
    { clave: 'standard', nombre: 'Standard' }, { clave: 'pioneer', nombre: 'Pioneer' }, { clave: 'modern', nombre: 'Modern' },
    { clave: 'commander', nombre: 'Commander' }, { clave: 'pauper', nombre: 'Pauper' }, { clave: 'legacy', nombre: 'Legacy' },
  ];
  formatoCaras = this.formatosCaras.find(f => f.clave === localStorage.getItem('magic.inicio.caras')) ?? this.formatosCaras[0];
  private carasPorFormato = new Map<string, any[]>();

  /** Cambia el formato de las más cotizadas; cada formato se pide una vez. */
  elegirCaras(f: { clave: string; nombre: string }, riel?: HTMLElement): void {
    this.formatoCaras = f;
    localStorage.setItem('magic.inicio.caras', f.clave);
    riel?.scrollTo({ left: 0 });
    const guardadas = this.carasPorFormato.get(f.clave);
    if (guardadas) { this.cotizadas = guardadas; return; }
    this.cotizadas = [];
    this.buscarCartas(`f:${f.clave} ${SIN_RAREZAS}`, 'eur').subscribe(c => {
      const caras = c.filter(x => x.prices?.eur).slice(0, 12);
      this.carasPorFormato.set(f.clave, caras);
      if (this.formatoCaras === f) { this.cotizadas = caras; }
    });
  }

  readonly ejemplos = ['Sheoldred', 'Dragones legendarios', 'Contrahechizos baratos', 'Tierras dobles'];
  private readonly consultas: Record<string, string> = {
    'Sheoldred': 'Sheoldred',
    'Dragones legendarios': 't:legendary t:dragon',
    'Contrahechizos baratos': 'o:"counter target spell" mv<=2',
    'Tierras dobles': 't:land is:dual',
  };

  readonly colores = [
    { nombre: 'Blanco', q: 'c=w', var: '--mana-w', cls: 'w', tinte: ['W'], simbolo: '{W}' },
    { nombre: 'Azul', q: 'c=u', var: '--mana-u', cls: 'u', tinte: ['U'], simbolo: '{U}' },
    { nombre: 'Negro', q: 'c=b', var: '--mana-b', cls: 'b', tinte: ['B'], simbolo: '{B}' },
    { nombre: 'Rojo', q: 'c=r', var: '--mana-r', cls: 'r', tinte: ['R'], simbolo: '{R}' },
    { nombre: 'Verde', q: 'c=g', var: '--mana-g', cls: 'g', tinte: ['G'], simbolo: '{G}' },
    { nombre: 'Multicolor', q: 'c:m', var: '--t2', cls: 'm', tinte: ['W', 'U', 'B', 'R', 'G'], simbolo: '{W}{U}{B}{R}{G}' },
    { nombre: 'Incoloro', q: 'c:c', var: '--plata', cls: 'c', tinte: [], simbolo: '{C}' },
  ];

  readonly tipos = [
    { nombre: 'Criaturas legendarias', q: 't:legendary t:creature', pie: 'Comandantes en potencia', carta: "Atraxa, Praetors' Voice" },
    { nombre: 'Planeswalkers', q: 't:planeswalker', pie: 'Los aliados más poderosos', carta: 'Jace, the Mind Sculptor' },
    { nombre: 'Instantáneos', q: 't:instant', pie: 'Respuestas en el turno rival', carta: 'Counterspell' },
    { nombre: 'Conjuros', q: 't:sorcery', pie: 'Magia en tu turno', carta: 'Wrath of God' },
    { nombre: 'Artefactos', q: 't:artifact -t:creature', pie: 'Máquinas y reliquias', carta: 'Sol Ring' },
    { nombre: 'Encantamientos', q: 't:enchantment -t:creature', pie: 'Efectos que se quedan', carta: 'Rhystic Study' },
    { nombre: 'Tierras especiales', q: 't:land -t:basic', pie: 'Más allá de las básicas', carta: "Gaea's Cradle" },
    { nombre: 'Arte sin marco', q: 'is:borderless r>=rare', pie: 'Ilustraciones a sangre', carta: 'Sheoldred, the Apocalypse' },
  ];
  /** Ilustración de cada tipo (una carta conocida), pedida de una vez. */
  artesTipo = new Map<string, string>();

  constructor(
    private router: Router,
    private http: HttpClient,
    public usuarios: UsuarioService,
    public tinte: TinteService,
    private archidekt: ArchidektService,
    private copias: CopiasService,
    private scryfall: ScryfallService
  ) { }

  get nombre(): string {
    const u = this.usuarios.usuario;
    return u?.nombre || u?.username || '';
  }

  populares: MazoPopular[] = [];

  /** Con sesión: qué parte de cada mazo popular tienes ya (id del mazo → 0..1). */
  tengoDe = new Map<number, number>();
  /** Mazos con comandante del usuario, para ver las novedades que les encajan. */
  misMazos: { album: AlbumInfo; ci: string }[] = [];
  paraMazo: { album: AlbumInfo; ci: string } | null = null;
  private novedadesTodas: any[] = [];
  private novedadesPorMazo = new Map<number, any[]>();
  /** Carta del día: su versión en español y por qué merece la pena mirarla. */
  espanolDe = new Map<string, any>();

  /** Comandantes más jugados (EDHREC): cada uno abre mazos populares para imprimir. */
  comandantes: any[] = [];

  /** Un mazo popular distinto cada semana, para imprimirlo de un clic. */
  get mazoSemana(): MazoPopular | null {
    // Uno que no tengas ya entre tus mazos
    const mios = new Set(this.misMazos.map(m => m.album.nombre.trim().toLowerCase()));
    const lista = this.populares.filter(m => !mios.has(m.nombre.trim().toLowerCase()));
    if (!lista.length) { return null; }
    const d = this.hoy;
    const semana = Math.floor((+d - +new Date(d.getFullYear(), 0, 1)) / (7 * 864e5));
    return lista[semana % lista.length];
  }

  /** Nombre corto del comandante para buscar mazos («Atraxa, Praetors' Voice» → «Atraxa»). */
  corto(c: any): string { return (c?.name ?? '').split(' // ')[0].split(',')[0]; }

  /** Qué te apetece jugar: cada tema filtra los comandantes (texto de reglas en Scryfall). */
  readonly temas = [
    { nombre: 'Lo más jugado', q: '' },
    { nombre: 'Fichas', q: 'o:"creature token"' },
    { nombre: 'Sacrificar', q: 'o:sacrifice' },
    { nombre: 'Contadores +1/+1', q: 'o:"+1/+1 counter"' },
    { nombre: 'Hechizos', q: 'o:"instant or sorcery"' },
    { nombre: 'Cementerio', q: 'o:graveyard' },
    { nombre: 'Tierras', q: '(o:landfall or o:"additional land")' },
    { nombre: 'Artefactos', q: 'o:artifact' },
    { nombre: 'Dragones', q: '(t:dragon or o:dragon)' },
    { nombre: 'Robar cartas', q: 'o:"draw a card"' },
  ];
  tema = this.temas[0];
  cargandoComandantes = false;

  elegirTema(t: { nombre: string; q: string }, riel?: HTMLElement): void {
    this.tema = t;
    this.cargandoComandantes = true;
    this.http.get<any>(`${API}/cards/search`, { params: { q: `is:commander legal:commander game:paper ${t.q}`.trim(), order: 'edhrec', unique: 'cards' } }).pipe(
      map(r => (r.data as any[]).slice(0, 12)), catchError(() => of([] as any[]))
    ).subscribe(c => {
      this.cargandoComandantes = false;
      if (this.tema !== t) { return; }
      this.comandantes = c;
      riel?.scrollTo({ left: 0, behavior: 'smooth' });
    });
  }

  ngOnInit(): void {
    this.elegirTema(this.tema);
    this.archidekt.mazos(3).subscribe({
      next: r => { this.populares = r.mazos.filter(m => m.imagen).slice(0, 12); this.cuantoTengo(); },
      error: () => { /* sin franja */ }
    });
    this.cargarDelDia();
    this.cargarNovedades();
    this.elegirCaras(this.formatoCaras);
    this.scryfall.porNombres(this.tipos.map(t => ({ name: t.carta }))).pipe(catchError(() => of({ data: [] as any[], not_found: [] }))).subscribe(r => {
      for (const t of this.tipos) {
        const c = r.data.find(d => d.name === t.carta);
        const a = this.arte(c);
        if (a) { this.artesTipo.set(t.nombre, a); }
      }
    });
    this.cargarMisMazos();
  }

  /** Abre el detalle de los mazos populares (el back los guarda un día) y mira cuántas de sus cartas tienes. */
  private cuantoTengo(): void {
    if (!this.usuarios.logueado || !this.populares.length) { return; }
    forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(
      switchMap(([todas, albumes]) => !todas.length ? of([]) : from(this.populares).pipe(
        mergeMap(m => this.archidekt.mazo(m.id).pipe(catchError(() => of(null))), 3),
        toArray(),
        map(detalles => ({ detalles, albumes }))
      ))
    ).subscribe((r: any) => {
      if (!r?.detalles) { return; }
      for (const d of r.detalles) {
        if (!d) { continue; }
        const cuentan = d.cartas.filter((c: any) => c.zona !== 'banquillo');
        const total = cuentan.reduce((n: number, c: any) => n + c.cantidad, 0);
        const tengo = cuentan.reduce((n: number, c: any) => n + Math.min(c.cantidad, this.copias.cuantasDeOracle(c.oracleId, r.albumes)), 0);
        if (total) { this.tengoDe.set(d.id, tengo / total); }
      }
    });
  }

  /** Identidad de color de cada mazo con comandante, a partir de la carta del comandante. */
  private cargarMisMazos(): void {
    if (!this.usuarios.logueado) { return; }
    forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(
      switchMap(([todas, albumes]) => {
        const mazos = albumes.filter(a => a.tipo === 'mazo');
        const comandantes = mazos.map(a => ({ album: a, ids: todas.filter(c => c.albumId === a.id && c.zona === 'comandante').map(c => c.scryfallId) }))
          .filter(m => m.ids.length).slice(0, 3);
        if (!comandantes.length) { return of([]); }
        return this.scryfall.coleccion(comandantes.flatMap(m => m.ids)).pipe(map(cartas => comandantes.map(m => ({
          album: m.album,
          ci: [...new Set(m.ids.flatMap(id => cartas.get(id)?.color_identity ?? []))].join('').toLowerCase() || 'c'
        }))));
      }),
      catchError(() => of([]))
    ).subscribe(m => this.misMazos = m);
  }

  /** Recién llegadas: todas las raras y míticas, o solo las que encajan en uno de tus mazos. */
  verNovedadesPara(m: { album: AlbumInfo; ci: string } | null, riel?: HTMLElement): void {
    this.paraMazo = m;
    riel?.scrollTo({ left: 0 });
    if (!m || !this.edicion) { this.novedades = this.novedadesTodas; return; }
    const guardadas = this.novedadesPorMazo.get(m.album.id);
    if (guardadas) { this.novedades = guardadas; return; }
    this.novedades = [];
    this.http.get<any>(`${API}/cards/search`, { params: { q: `e:${this.edicion.code} id<=${m.ci} -t:basic ${SIN_RAREZAS}`, order: 'edhrec', dir: 'asc', unique: 'cards' } }).pipe(
      map(r => (r.data as any[]).slice(0, 14)), catchError(() => of([] as any[]))
    ).subscribe(c => { this.novedadesPorMazo.set(m.album.id, c); if (this.paraMazo === m) { this.novedades = c; } });
  }

  simbolosCi(ci: string): string { return ci.toUpperCase().split('').map(l => `{${l}}`).join(''); }

  /** Por qué mirar la carta del día: lo que tiene de especial, en una o dos frases. */
  porque(c: any): string[] {
    if (!c) { return []; }
    const r: string[] = [];
    if (c.edhrec_rank && c.edhrec_rank <= 1500) { r.push(`Una de las más jugadas en Commander: puesto ${c.edhrec_rank.toLocaleString('es')} en EDHREC.`); }
    const efectos: string[] = c.frame_effects ?? [];
    if (c.border_color === 'borderless') { r.push('Arte sin marco: la ilustración ocupa toda la carta.'); }
    else if (efectos.includes('showcase')) { r.push('Versión de vitrina, con un marco especial de su edición.'); }
    else if (efectos.includes('extendedart')) { r.push('Arte extendido hasta los bordes.'); }
    if (!c.reprint && r.length < 3) { r.push('Es su primera impresión: no la vas a encontrar antes.'); }
    const eur = +(c.prices?.eur ?? c.prices?.eur_foil ?? 0);
    if (eur >= 5 && r.length < 2) { r.push(`El original ronda los ${eur.toLocaleString('es', { maximumFractionDigits: eur >= 100 ? 0 : 2 })} €; en proxy te cuesta una hoja.`); }
    return r.slice(0, 2);
  }

  /** Búsqueda de cartas parecidas: mismo subtipo (o tipo) y mismos colores. */
  parecidas(c: any): string {
    const linea: string = c?.type_line ?? c?.card_faces?.[0]?.type_line ?? '';
    const [tipos, subtipos] = linea.split(' // ')[0].split(' — ');
    const sub = subtipos?.trim().split(' ')[0];
    const tipo = tipos?.trim().split(' ').pop()?.toLowerCase();
    const colores = (c?.colors ?? c?.card_faces?.[0]?.colors ?? []).join('').toLowerCase() || 'c';
    return `${sub ? 't:' + sub.toLowerCase() : 't:' + tipo} c=${colores} -!"${(c?.name ?? '').replace(/"/g, '')}"`;
  }

  buscar(q = this.busquedaCartas.trim()): void {
    if (q) { this.router.navigate(['/buscar', 'cards', q]); }
  }

  ejemplo(e: string): void { this.buscar(this.consultas[e] ?? e); }

  /** La misma carta para todos durante el día: se elige con la fecha como semilla. */
  private cargarDelDia(): void {
    const q = `r>=rare is:hires (is:borderless or is:showcase or is:extendedart) ${SIN_RAREZAS}`;
    const d = this.hoy;
    const semilla = d.getFullYear() * 1000 + Math.floor((+d - +new Date(d.getFullYear(), 0, 0)) / 864e5);
    const azar = (n: number) => { let x = Math.sin(semilla) * 10000; return Math.floor((x - Math.floor(x)) * n); };
    this.http.get<any>(`${API}/cards/search`, { params: { q, order: 'released', unique: 'cards' } }).pipe(
      // Solo la primera página (las 175 más recientes): una petición menos antes de pintar la portada
      map(r => ({ data: r.data as any[], i: azar((r.data ?? []).length) })),
      // La del día y las cuatro siguientes de la misma página
      map(({ data, i }) => Array.from({ length: Math.min(5, data.length) }, (_, k) => data[(i + k) % data.length])),
      catchError(() => of([] as any[]))
    ).subscribe(cs => {
      this.destacadas = cs;
      this.scryfall.enEspanol(cs.map(c => c.oracle_id).filter(Boolean)).subscribe(m => this.espanolDe = m);
      this.mostrar(0);
      this.arrancar();
    });
  }

  ngOnDestroy(): void { clearInterval(this.reloj); }

  private arrancar(): void {
    clearInterval(this.reloj);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || this.destacadas.length < 2) { return; }
    this.reloj = setInterval(() => { if (!this.pausado && !document.hidden) { this.mostrar(this.actual + 1); } }, this.cada);
  }

  mostrar(i: number): void {
    const n = this.destacadas.length; if (!n) { return; }
    this.actual = (i + n) % n;
    this.delDia = this.destacadas[this.actual];
    this.tinte.set(this.tinte.deCarta(this.delDia));
  }

  /** Elegir a mano reinicia la cuenta para que no cambie justo después. */
  ir(i: number): void { this.mostrar(i); this.arrancar(); }

  /** Posición de cada carta en el abanico: 0 delante, 1 y 2 detrás, el resto escondidas. */
  posicion(i: number): number {
    const n = this.destacadas.length;
    return (i - this.actual + n) % n;
  }

  private cargarNovedades(): void {
    const hoy = new Date().toISOString().slice(0, 10);
    this.http.get<any>(`${API}/sets`).pipe(
      map(r => (r.data as Edicion[])
        .filter(s => !s.digital && s.released_at <= hoy && ['expansion', 'core', 'masters', 'draft_innovation'].includes(s.set_type) && s.card_count > 50)
        .sort((a, b) => b.released_at.localeCompare(a.released_at))[0]),
      switchMap(e => {
        this.edicion = e ?? null;
        return e ? this.buscarCartas(`e:${e.code} r>=rare ${SIN_RAREZAS}`, 'rarity') : of([]);
      }),
      catchError(() => of([]))
    ).subscribe(c => { this.novedadesTodas = c.slice(0, 14); if (!this.paraMazo) { this.novedades = this.novedadesTodas; } });
  }

  private buscarCartas(q: string, order: string) {
    return this.http.get<any>(`${API}/cards/search`, { params: { q, order, dir: 'desc', unique: 'cards' } }).pipe(
      map(r => r.data as any[]),
      catchError(() => of([] as any[]))
    );
  }

  /** Imagen de la carta (o de su primera cara) al tamaño pedido. */
  imagen(c: any, tam: 'normal' | 'large'): string | undefined {
    return c?.image_uris?.[tam] ?? c?.card_faces?.[0]?.image_uris?.[tam];
  }

  arte(c: any): string | undefined {
    return c?.image_uris?.art_crop ?? c?.card_faces?.[0]?.image_uris?.art_crop;
  }

  /** El aura va muy desenfocada: basta la imagen pequeña de la carta (unos 10 KB en vez de 100). */
  aura(c: any): string | undefined {
    return c?.image_uris?.small ?? c?.card_faces?.[0]?.image_uris?.small;
  }

  ambientacion(c: any): string | undefined {
    return c?.flavor_text ?? c?.card_faces?.[0]?.flavor_text;
  }

  desplazar(riel: HTMLElement, sentido: number): void {
    riel.scrollBy({ left: sentido * riel.clientWidth * 0.85, behavior: 'smooth' });
  }

  volverAlDia(): void {
    if (this.delDia) { this.tinte.set(this.tinte.deCarta(this.delDia)); } else { this.tinte.reset(); }
  }

  irColor(c: { q: string }): void { this.buscar(c.q); }
}
