import { ArchidektService, Comandante, imagenScryfall } from 'src/app/core/services/data/archidekt.service';
import { ColaService } from 'src/app/core/services/local/cola.service';
import { forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { dialogo } from 'src/app/core/util/dialogo';
import { CardFace, Carta } from 'src/app/core/models/carta';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { PuertaService } from 'src/app/core/services/local/puerta.service';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { PreciosService, linea } from 'src/app/core/services/data/precios.service';
import { AlbumInfo, Copia, ESTADOS, IDIOMAS, ACABADOS, Acabado } from 'src/app/core/models/copia';

const FORMATOS: { clave: string; nombre: string }[] = [
  { clave: 'standard', nombre: 'Standard' }, { clave: 'pioneer', nombre: 'Pioneer' }, { clave: 'modern', nombre: 'Modern' },
  { clave: 'legacy', nombre: 'Legacy' }, { clave: 'vintage', nombre: 'Vintage' }, { clave: 'pauper', nombre: 'Pauper' },
  { clave: 'commander', nombre: 'Commander' }, { clave: 'brawl', nombre: 'Brawl' },
];

const RAREZAS: Record<string, string> = {
  common: 'Común', uncommon: 'Infrecuente', rare: 'Rara', mythic: 'Mítica', special: 'Especial', bonus: 'Extra',
};

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-carta',
  templateUrl: './carta.component.html',
  styleUrls: ['./carta.component.css']
})
export class CartaComponent implements OnInit, OnDestroy {

  id_carta: number;
  scryfall_id: string;
  carta_en_album = false;

  carta: any;
  cara = 0;
  albumes: { id: string; nombre: string; tipo?: string }[] = [];
  todosAlbumes: AlbumInfo[] = [];
  copia: Copia | null = null;
  /** Dónde tiene el usuario esta impresión. */
  presencia: { album: AlbumInfo; cantidad: number; copia: Copia }[] = [];
  /** Cuándo la guardaste por primera vez y la línea de su precio en los días guardados. */
  guardadaEl: string | null = null;
  trazaPrecio = '';
  desdePrecio: string | null = null;
  foil = false;
  readonly estados = ESTADOS;
  readonly idiomas = IDIOMAS;
  readonly formatos = FORMATOS;
  menuAbierto = false;
  guardando = false;
  fallo = false;

  @ViewChild('zoom') zoom: ElementRef<HTMLDialogElement>;
  @ViewChild('guardar') guardar: ElementRef<HTMLElement>;

  constructor(
    private usuarioService: UsuarioService,
    private activatedRoute: ActivatedRoute,
    private scryfallService: ScryfallService,
    private tinte: TinteService,
    private aviso: AvisoService,
    private location: Location,
    private puerta: PuertaService,
    private router: Router,
    private copiasService: CopiasService,
    private precios: PreciosService,
    private cola: ColaService,
    private archidekt: ArchidektService
  ) {
    // La carta llega en el estado de la navegación desde la rejilla: así se pinta al instante
    // y la transición la hace volar desde su sitio.
    const nav = (router as any).currentNavigation?.() ?? (router as any).getCurrentNavigation?.();
    this.previa = nav?.extras?.state?.carta ?? history.state?.carta;
  }

  private previa: any;

  ngOnInit(): void {
    this.activatedRoute.paramMap.subscribe(params => {
      this.id_carta = parseInt(params.get('id'));
      this.scryfall_id = params.get('scid');
      this.carta_en_album = !!this.id_carta;
      this.cara = 0;
      this.obtenerCarta();
      this.cargarPresencia();
      if (this.usuarioService.logueado && this.puerta.tomar(this.scryfall_id) === 'guardar') {
        this.menuAbierto = true;
        this.aviso.mostrar('Sesión iniciada. Elige dónde guardarla.');
        setTimeout(() => this.guardar?.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' }), 450);
      }
    });
    this.obtenerAlbumes();
  }

  nuevoAlbum = '';

  /** Visitantes: la puerta. Con sesión: el menú de álbumes. */
  abrirGuardar(): void {
    if (!this.usuarioService.logueado) {
      this.puerta.abrir({ carta: this.carta, accion: 'guardar', volver: this.router.url });
      return;
    }
    this.menuAbierto = !this.menuAbierto;
  }

  /** Crea un álbum desde el propio menú y guarda la carta en él. */
  crearYGuardar(): void {
    const nombre = this.nuevoAlbum.trim() || 'Mi colección';
    this.guardando = true;
    this.copiasService.crearAlbum({ nombre }).subscribe({
      next: album => {
        const a = { id: String(album.id), nombre: album.nombre, tipo: 'album' };
        this.albumes = [...this.albumes, a];
        this.nuevoAlbum = '';
        this.guardarEn(a);
      },
      error: () => {
        this.guardando = false;
        this.aviso.mostrar('No se ha podido crear el álbum. Inténtalo de nuevo.');
      }
    });
  }

  ngOnDestroy(): void {
    this.tinte.reset();
  }

  /** Cartas transformables: cada cara tiene su propia imagen. */
  get dobleCara(): boolean {
    return !!this.carta?.card_faces?.[1]?.image_uris && !this.carta?.image_uris;
  }

  get caraActual(): any {
    return this.dobleCara ? this.carta.card_faces[this.cara] : this.carta;
  }

  /** Bloques de texto: uno por cara en cartas partidas o aventuras, uno solo en el resto. */
  get bloques(): CardFace[] {
    if (!this.carta) { return []; }
    if (this.dobleCara) { return [this.carta.card_faces[this.cara]]; }
    return this.carta.card_faces?.length ? this.carta.card_faces : [this.carta];
  }

  imagen(indice: number, tam: 'large' | 'png' = 'large'): string {
    if (this.dobleCara) { return this.carta.card_faces[indice].image_uris[tam]; }
    return this.carta?.image_uris?.[tam] ?? this.carta?.card_faces?.[0]?.image_uris?.[tam];
  }

  /** Ilustración sin marco de la cara visible, para el aura del fondo. */
  get arte(): string | undefined {
    const caras = this.carta?.card_faces;
    return (this.dobleCara ? caras[this.cara]?.image_uris?.art_crop : null)
      ?? this.carta?.image_uris?.art_crop ?? caras?.[0]?.image_uris?.art_crop;
  }

  get rareza(): string {
    return RAREZAS[this.carta?.rarity] ?? this.carta?.rarity;
  }

  /** Texto de reglas en párrafos, con el texto recordatorio en cursiva como en la carta impresa. */
  reglas(texto?: string): string {
    if (!texto) { return ''; }
    return texto
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .split('\n')
      .map(p => `<p>${p.replace(/\(([^)]*)\)/g, '<i>($1)</i>')}</p>`)
      .join('');
  }

  /** Nombre impreso en español; en las partidas y de dos caras está en cada cara. */
  get nombreEspanola(): string {
    const e = this.espanola; if (!e) { return ''; }
    return e.printed_name || (e.card_faces ?? []).map((f: any) => f.printed_name).filter(Boolean).join(' // ') || e.name;
  }

  /** Cartas que se leen giradas: partidas y batallas (90°), las «flip» de Kamigawa (180°). */
  giro = 0;
  get giroPosible(): 0 | 90 | 180 {
    const l = this.carta?.layout;
    if (l === 'flip') { return 180; }
    if (l === 'split' && !/Aftermath/i.test((this.carta as any)?.keywords?.join(' ') ?? '')) { return 90; }
    if (l === 'battle' || /\bBattle\b/.test(this.carta?.type_line ?? '') || l === 'planar') { return 90; }
    return 0;
  }
  girar(): void { this.giro = this.giro ? 0 : this.giroPosible; }

  voltear(): void {
    this.cara = this.cara ? 0 : 1;
    this.tinte.set(this.tinte.deCarta(this.caraActual.colors?.length ? this.caraActual : this.carta));
  }

  ampliar(): void {
    this.zoom?.nativeElement.showModal();
  }

  volver(): void {
    this.location.back();
  }

  /** La impresión en español de esta carta, si la hay y la que se ve no lo es. */
  espanola: any = null;

  private buscarEspanola(): void {
    this.espanola = null;
    const c = this.carta;
    if (!c?.oracle_id || c.lang === 'es') { return; }
    this.scryfallService.enEspanol([c.oracle_id]).subscribe(m => {
      if (this.carta === c) { this.espanola = m.get(c.oracle_id) ?? null; }
    });
  }

  obtenerCarta(): void {
    this.fallo = false;
    const previa = this.previa;
    this.previa = null;
    if (previa?.id === this.scryfall_id && (previa.image_uris || previa.card_faces) && previa.rarity) {
      this.carta = previa;
      this.tinte.set(this.tinte.deCarta(previa));
      this.buscarEspanola();
      this.cargarComandante();
      return;
    }
    this.scryfallService.getCard(this.scryfall_id).subscribe({
      next: response => {
        this.carta = response as Carta;
        this.tinte.set(this.tinte.deCarta(this.carta));
        this.buscarEspanola();
        this.cargarComandante();
      },
      error: () => this.fallo = true
    });
  }

  obtenerAlbumes(): void {
    const usuario = this.usuarioService.usuario;
    if (!this.usuarioService.logueado) { return; }
    this.copiasService.albumes().subscribe(response => {
      this.todosAlbumes = response;
      this.albumes = response.filter(a => a.tipo !== 'mazo').map(a => ({ id: String(a.id), nombre: a.nombre, tipo: a.tipo }));
      this.mazosUsuario = response.filter(a => a.tipo === 'mazo').map(a => ({ id: String(a.id), nombre: a.nombre, tipo: a.tipo }));
      this.cargarPresencia();
    });
  }

  guardarEn(album: { id: string; nombre: string }): void {
    this.guardando = true;
    const acabado: Acabado = this.foil && this.tieneFoil ? 'foil' : (this.soloFoil ? 'foil' : 'normal');
    this.copiasService.anadir(+album.id, this.carta, { acabado }).subscribe({
      next: () => {
        this.guardando = false;
        this.menuAbierto = false;
        this.aviso.mostrar(`${acabado === 'foil' ? 'Foil guardada' : 'Guardada'} en «${album.nombre}»`);
        this.cargarPresencia();
      },
      error: () => {
        this.guardando = false;
        this.aviso.mostrar('No se ha podido guardar. Inténtalo de nuevo.');
      }
    });
  }

  borrarCarta(): void {
    dialogo({
      title: '¿Quitar esta carta del álbum?',
      text: `${this.carta.name} saldrá del álbum. Puedes volver a guardarla cuando quieras.`,
      showCancelButton: true,
      confirmButtonText: 'Quitar del álbum',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(result => {
      if (result.isConfirmed) {
        this.copiasService.editar(this.id_carta, { cantidad: 0 }).subscribe(() => {
          this.aviso.mostrar(`${this.carta.name} ya no está en el álbum`);
          this.location.back();
        });
      }
    });
  }


  get tieneFoil(): boolean { return (this.carta?.finishes ?? []).includes('foil'); }
  get soloFoil(): boolean { const f = this.carta?.finishes ?? []; return f.length > 0 && !f.includes('nonfoil') && f.includes('foil'); }
  get acabadosPosibles(): Acabado[] {
    const f: string[] = this.carta?.finishes ?? ['nonfoil'];
    return (['normal', 'foil', 'etched'] as Acabado[]).filter(a => f.includes(a === 'normal' ? 'nonfoil' : a) || a === this.copia?.acabado);
  }
  nombreAcabado(a: Acabado): string { return ACABADOS[a]; }

  legalidad(clave: string): string { return this.carta?.legalities?.[clave] ?? 'not_legal'; }

  /** En qué álbumes está esta impresión, y la copia concreta si la ficha se abrió desde un álbum. */
  private cargarPresencia(): void {
    if (!this.usuarioService.logueado || !this.scryfall_id) { return; }
    this.copiasService.todas().subscribe(cs => {
      const porId = new Map(this.todosAlbumes.map(a => [a.id, a]));
      this.copia = this.id_carta ? cs.find(c => c.id === this.id_carta) ?? null : null;
      this.presencia = cs.filter(c => c.scryfallId === this.scryfall_id && porId.has(c.albumId))
        .map(c => ({ album: porId.get(c.albumId)!, cantidad: c.cantidad, copia: c }));
      const fechas = cs.filter(c => c.scryfallId === this.scryfall_id && c.fechaAlta).map(c => c.fechaAlta!).sort();
      this.guardadaEl = fechas[0] ?? null;
    });
    this.precios.deCarta(this.scryfall_id).subscribe(ps => {
      const v = ps.map(p => p.eur ?? p.eurFoil).filter((x): x is number => x != null);
      this.trazaPrecio = linea(v, 120, 28, 3);
      this.desdePrecio = ps[0]?.fecha ?? null;
    });
  }

  /** Guarda un cambio de la copia al momento. */
  cambiarCopia(cambios: Partial<Copia> & { album?: number }): void {
    if (!this.copia) { return; }
    const antes = { ...this.copia };
    Object.assign(this.copia, cambios);
    this.copiasService.editar(this.copia.id, cambios).subscribe({
      next: r => {
        if (r?.borrada) {
          this.aviso.mostrar(`${this.carta.name} ya no está en el álbum`);
          this.location.back();
          return;
        }
        if (cambios.album) {
          const destino = this.todosAlbumes.find(a => a.id === cambios.album);
          this.aviso.mostrar(`Movida a «${destino?.nombre ?? 'otro álbum'}»`);
          this.router.navigate(['/carta', this.carta.id, r.id], { replaceUrl: true });
          return;
        }
        this.aviso.mostrar('Guardado');
      },
      error: () => {
        this.copia = antes;
        this.aviso.mostrar('No se ha podido guardar el cambio.');
      }
    });
  }

  sumar(n: number): void {
    if (!this.copia) { return; }
    const nueva = this.copia.cantidad + n;
    if (nueva <= 0) { this.borrarCarta(); return; }
    this.cambiarCopia({ cantidad: nueva });
  }

  get albumDeLaCopia(): AlbumInfo | undefined { return this.todosAlbumes.find(a => a.id === this.copia?.albumId); }
  get otrosAlbumes(): AlbumInfo[] { return this.todosAlbumes.filter(a => a.id !== this.copia?.albumId && a.tipo !== 'mazo'); }

  get impresiones(): string { return `!"${this.carta?.name}"`; }

  @HostListener('document:click', ['$event'])
  cerrarMenu(e: MouseEvent): void {
    if (this.menuAbierto && !this.guardar?.nativeElement.contains(e.target as Node)) {
      this.menuAbierto = false;
    }
  }

  @HostListener('document:keydown.escape')
  escape(): void {
    this.menuAbierto = false;
  }

  /** Copias de esta carta en la cola de impresión. */
  get enCola(): number { return this.carta ? this.cola.cuantas(this.carta.id) : 0; }

  aLaHoja(): void {
    this.cola.anadir(this.carta);
    this.aviso.mostrar(`Añadida a la hoja: llevas ${this.cola.total} ${this.cola.total === 1 ? 'carta' : 'cartas'}.`, 6000,
      { texto: 'Ver la hoja', hacer: () => this.router.navigateByUrl('/imprimir') });
  }


  // ---------- Como comandante ----------
  comandante: Comandante | null = null;
  cargandoComandante = false;
  img = imagenScryfall;
  /** Grupos de las cartas más jugadas, por tipo principal. */
  gruposComandante: { titulo: string; cartas: Comandante['cartas'] }[] = [];

  /** Estilo elegido (etiqueta de Archidekt) y los que salen en al menos tres mazos de la muestra. */
  estilo: string | null = null;
  estilos: { nombre: string; mazos: number }[] = [];
  /** Mazos de la muestra que cuentan ahora (todos, o los del estilo elegido). */
  private base: Set<number> = new Set();
  /** Cuenta de cada carta dentro de la base actual. */
  private cuenta = new Map<string, number>();
  montando = false;
  /** Tus mazos, para añadir la carta desde el mismo menú que los álbumes. */
  mazosUsuario: { id: string; nombre: string; tipo: string }[] = [];
  get baseTam(): number { return this.base.size; }
  get logueado(): boolean { return this.usuarioService.logueado; }
  faltanCargando = false;

  private cargarComandante(): void {
    this.comandante = null; this.gruposComandante = []; this.estilo = null; this.estilos = [];
    const c: any = this.carta;
    const tipo = (c?.type_line ?? '').split('//')[0];
    const puede = /Legendary/.test(tipo) && /Creature/.test(tipo) || /can be your commander/.test(c?.oracle_text ?? '');
    if (!puede || c.legalities?.commander === 'banned') { return; }
    const nombre = c.name.split(' // ')[0];
    this.cargandoComandante = true;
    this.archidekt.comandante(nombre).subscribe({
      next: r => {
        if (this.carta !== c) { return; }
        this.cargandoComandante = false;
        if (!r.muestra || !r.cartas.some(x => x.nombre !== nombre)) { return; }
        this.comandante = r;
        const leidos = new Set(r.leidos ?? []);
        const veces = new Map<string, number>();
        r.mazos.filter(m => leidos.has(m.id)).forEach(m => new Set(m.etiquetas ?? []).forEach(t => veces.set(t, (veces.get(t) ?? 0) + 1)));
        this.estilos = [...veces].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([nombre, mazos]) => ({ nombre, mazos }));
        this.agrupar();
      },
      error: () => this.cargandoComandante = false
    });
  }

  elegirEstilo(e: string | null): void { this.estilo = this.estilo === e ? null : e; this.agrupar(); }

  /** Rehace los grupos con la base actual: cartas en al menos un cuarto de esos mazos. */
  private agrupar(): void {
    const r = this.comandante; if (!r) { return; }
    const nombre = this.carta!.name.split(' // ')[0];
    const leidos = r.leidos?.length ? r.leidos : r.mazos.slice(0, r.muestra).map(m => m.id);
    this.base = new Set(this.estilo ? r.mazos.filter(m => leidos.includes(m.id) && m.etiquetas?.includes(this.estilo!)).map(m => m.id) : leidos);
    this.cuenta = new Map(r.cartas.map(x => [x.oracleId, x.en ? x.en.filter(id => this.base.has(id)).length : x.mazos]));
    const otras = r.cartas.filter(x => x.nombre !== nombre && this.pct(x) >= 25).sort((a, b) => this.veces(b) - this.veces(a));
    const orden: [string, (t: string[]) => boolean][] = [
      ['Criaturas', t => t.includes('Creature')], ['Tierras', t => t.includes('Land')],
      ['Artefactos', t => t.includes('Artifact')], ['Encantamientos', t => t.includes('Enchantment')],
      ['Instantáneos y conjuros', t => t.includes('Instant') || t.includes('Sorcery')], ['Otras', () => true]];
    const usadas = new Set<string>();
    this.gruposComandante = orden.map(([titulo, es]) => {
      const todas = otras.filter(x => !usadas.has(x.oracleId) && es(x.tipos ?? []));
      todas.forEach(x => usadas.add(x.oracleId));
      return { titulo, cartas: todas.slice(0, 18) };
    }).filter(g => g.cartas.length);
  }

  veces(x: Comandante['cartas'][number]): number { return this.cuenta.get(x.oracleId) ?? x.mazos; }

  /** El núcleo: lo que lleva al menos la mitad de los mazos (del estilo elegido, si hay uno). */
  get nucleo(): Comandante['cartas'] {
    const nombre = this.carta?.name.split(' // ')[0];
    return (this.comandante?.cartas ?? []).filter(x => x.nombre !== nombre && this.pct(x) >= 50 && this.veces(x) >= 2);
  }

  /** Crea un mazo de Commander con este comandante y su núcleo, para seguir montándolo. */
  montarMazo(): void {
    const c: any = this.carta; if (!c || this.montando) { return; }
    if (!this.usuarioService.logueado) { this.router.navigate(['/login'], { queryParams: { volver: this.router.url } }); return; }
    this.montando = true;
    const nombre = (c.printed_name || c.name).split(' // ')[0];
    const copias = [
      { scryfallId: c.id, nombre: c.name, oracleId: c.oracle_id ?? c.card_faces?.[0]?.oracle_id, cantidad: 1, acabado: 'normal', zona: 'comandante' },
      ...this.nucleo.map(x => ({ scryfallId: x.scryfallId, nombre: x.nombre, oracleId: x.oracleId, cantidad: 1, acabado: 'normal', zona: 'principal' }))
    ];
    const estilo = this.estilo ? ` (${this.estilo})` : '';
    this.copiasService.crearAlbum({ nombre: `${nombre}${estilo}`.slice(0, 80), tipo: 'mazo', formato: 'commander',
      descripcion: `Empezado con las cartas que llevan al menos la mitad de sus mazos más vistos en Archidekt${estilo}.` }).subscribe({
      next: nuevo => this.copiasService.lote(nuevo.id, copias as any).subscribe({
        next: () => { this.aviso.mostrar(`Mazo creado con ${copias.length} cartas. Te faltan ${100 - copias.length} para llegar a 100.`); this.router.navigate(['/mazo', nuevo.id]); },
        error: () => { this.montando = false; this.aviso.mostrar('El mazo se creó, pero no se pudieron añadir las cartas.'); }
      }),
      error: () => { this.montando = false; this.aviso.mostrar('No se ha podido crear el mazo.'); }
    });
  }

  /** Manda a la hoja de impresión el núcleo, quitando lo que ya tienes en tus álbumes si tienes cuenta. */
  aLaHojaNucleo(): void {
    const nucleo = this.nucleo; if (!nucleo.length || this.faltanCargando) { return; }
    this.faltanCargando = true;
    const tengo$ = this.usuarioService.logueado
      ? forkJoin([this.copiasService.todas(), this.copiasService.albumes()]).pipe(map(([, albumes]) => (o: string) => this.copiasService.cuantasDeOracle(o, albumes) > 0))
      : of((_: string) => false);
    tengo$.subscribe({
      next: tengo => {
        const faltan = nucleo.filter(x => !tengo(x.oracleId));
        if (!faltan.length) { this.faltanCargando = false; this.aviso.mostrar('Ya tienes todas en tu colección.'); return; }
        this.scryfallService.coleccion(faltan.map(x => x.scryfallId)).subscribe({
          next: m => {
            this.faltanCargando = false;
            faltan.forEach(x => m.get(x.scryfallId) && this.cola.anadir(m.get(x.scryfallId)));
            const yaTenias = nucleo.length - faltan.length;
            this.aviso.mostrar(`${faltan.length} a la hoja${yaTenias ? ` (ya tenías ${yaTenias})` : ''}.`, 6000,
              { texto: 'Ver la hoja', hacer: () => this.router.navigateByUrl('/imprimir') });
          },
          error: () => { this.faltanCargando = false; this.aviso.mostrar('No podemos consultar el catálogo de cartas ahora mismo.'); }
        });
      },
      error: () => { this.faltanCargando = false; }
    });
  }

  pct(x: Comandante['cartas'][number]): number { return this.base.size ? Math.round(this.veces(x) * 100 / this.base.size) : 0; }

}
