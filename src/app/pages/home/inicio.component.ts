import { ArchidektService, MazoPopular } from 'src/app/core/services/data/archidekt.service';
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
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
    { nombre: 'Criaturas legendarias', q: 't:legendary t:creature', pie: 'Comandantes en potencia' },
    { nombre: 'Planeswalkers', q: 't:planeswalker', pie: 'Los aliados más poderosos' },
    { nombre: 'Instantáneos', q: 't:instant', pie: 'Respuestas en el turno rival' },
    { nombre: 'Conjuros', q: 't:sorcery', pie: 'Magia en tu turno' },
    { nombre: 'Artefactos', q: 't:artifact -t:creature', pie: 'Máquinas y reliquias' },
    { nombre: 'Encantamientos', q: 't:enchantment -t:creature', pie: 'Efectos que se quedan' },
    { nombre: 'Tierras especiales', q: 't:land -t:basic', pie: 'Más allá de las básicas' },
    { nombre: 'Arte sin marco', q: 'is:borderless r>=rare', pie: 'Ilustraciones a sangre' },
  ];

  constructor(
    private router: Router,
    private http: HttpClient,
    public usuarios: UsuarioService,
    public tinte: TinteService,
    private archidekt: ArchidektService
  ) { }

  get nombre(): string {
    const u = this.usuarios.usuario;
    return u?.nombre || u?.username || '';
  }

  populares: MazoPopular[] = [];

  ngOnInit(): void {
    this.archidekt.mazos(3).subscribe({ next: r => this.populares = r.mazos.filter(m => m.imagen).slice(0, 12), error: () => { /* sin franja */ } });
    this.cargarDelDia();
    this.cargarNovedades();
    this.elegirCaras(this.formatoCaras);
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
      switchMap(r => {
        const i = azar(r.total_cards);
        const pagina = Math.floor(i / 175) + 1;
        return pagina === 1 ? of({ data: r.data, i }) :
          this.http.get<any>(`${API}/cards/search`, { params: { q, order: 'released', unique: 'cards', page: pagina } }).pipe(map(p => ({ data: p.data, i })));
      }),
      // La del día y las cuatro siguientes de la misma página
      map(({ data, i }) => Array.from({ length: Math.min(5, data.length) }, (_, k) => data[(i + k) % data.length])),
      catchError(() => of([] as any[]))
    ).subscribe(cs => {
      this.destacadas = cs;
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
    ).subscribe(c => this.novedades = c.slice(0, 14));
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
