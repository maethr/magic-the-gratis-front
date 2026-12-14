import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy, ViewChild, ElementRef, NgZone } from '@angular/core';
import { combineLatest } from 'rxjs';
import { BuscadorAvanzadoComponent } from 'src/app/layout/components/buscador-avanzado/buscador-avanzado.component';
import { Pieza, explicar, quitar, cuantosFiltros, partirConsulta } from 'src/app/core/models/consulta';
import { ActivatedRoute, Router } from '@angular/router';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { Carta } from 'src/app/core/models/carta';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { PuertaService } from 'src/app/core/services/local/puerta.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { AlbumInfo } from 'src/app/core/models/copia';

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-buscador',
  templateUrl: './buscador.component.html',
  styleUrls: ['./buscador.component.css']
})
export class BuscadorComponent implements OnInit {

  @ViewChild(BuscadorAvanzadoComponent) avanzado!: BuscadorAvanzadoComponent;

  /** Scryfall sirve 175 cartas por página. */
  readonly porPagina = 175;
  piezas: Pieza[] = [];
  private nombresEdicion = new Map<string, string>();

  cartas: Carta[] = [];
  textoBuscado = '';
  consulta = '';
  tipoBusqueda = 'cards';
  densidad: 'comoda' | 'compacta' = 'comoda';

  total = 0;
  pagina = 1;
  hayMas = false;

  cargando = false;
  sinResultados = false;
  fallo = false;
  saturado = false;
  /** La búsqueda se repitió con nombres en español. */
  enEspanol = false;
  /** Cartas cuyo nombre impreso en español coincide con lo buscado (p. ej. «Rayo» → Lightning Bolt). */
  traducciones: { es: string; en: string; id: string }[] = [];

  esqueletos = Array.from({ length: 12 });

  ejemplos = [
    { q: 'Lightning Bolt', texto: 'Una carta por su nombre' },
    { q: 't:legendary t:dragon', texto: 'Dragones legendarios' },
    { q: 'c>=g mv=3 kw:trample', texto: 'Verdes de coste 3 que arrollan' },
    { q: 'c>=u o:"draw a card" mv<=2', texto: 'Robo azul barato' },
    { q: 't:land is:fullart', texto: 'Tierras de arte completo' },
    { q: 'is:commander id<=br order:edhrec', texto: 'Comandantes negro-rojos más jugados' },
  ];

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private scryfallService: ScryfallService,
    public copias: CopiasService,
    public usuarios: UsuarioService,
    private puerta: PuertaService,
    private aviso: AvisoService,
    private prefs: PreferenciasService,
    private zona: NgZone
  ) { }

  /** Álbum donde cae cada + del buscador. */
  destinos: AlbumInfo[] = [];
  destino: number | null = null;
  anadidas = 0;
  latido = false;
  todasAlbumes: AlbumInfo[] = [];

  private cargarDestinos(): void {
    if (!this.usuarios.logueado) { return; }
    this.copias.albumes().subscribe(as => {
      this.todasAlbumes = as;
      this.destinos = as;
      const pedido = +(this.activatedRoute.snapshot.queryParamMap.get('en') ?? 0);
      const guardado = +(localStorage.getItem('magic.destino') ?? 0);
      const elegido = [pedido, guardado].find(id => id && as.some(a => a.id === id));
      this.destino = elegido ?? this.destinos[0]?.id ?? null;
    });
    this.copias.todas().subscribe();
  }

  cambiarDestino(): void {
    if (this.destino) { localStorage.setItem('magic.destino', String(this.destino)); }
  }

  get tipoDestino(): string { return this.todasAlbumes.find(a => a.id === this.destino)?.tipo ?? 'album'; }

  get nombreDestino(): string { return this.todasAlbumes.find(a => a.id === this.destino)?.nombre ?? ''; }

  // Autocompletar, historial y filtro de lo que ya tienes
  sugerencias: string[] = [];
  private sugerir$ = new Subject<string>();
  recientes: string[] = JSON.parse(localStorage.getItem('magic.recientes') ?? '[]');
  soloMias = false;
  get visibles(): any[] { return (this.soloMias ? this.cartas.filter(c => this.tengo(c) > 0) : this.cartas).slice(0, this.tope); }
  /**
   * Cuántas cartas se pintan ya: primero las que caben en pantalla y el resto por tandas,
   * para que la página responda enseguida aunque la búsqueda traiga 175.
   */
  tope = 24;
  private observador?: IntersectionObserver;
  /** Marca al final de la rejilla: al acercarse, se pintan 48 más. */
  @ViewChild('centinela') set centinela(el: ElementRef<HTMLElement> | undefined) {
    this.observador?.disconnect();
    if (!el) { return; }
    this.observador = new IntersectionObserver(e => {
      if (e[0]?.isIntersecting && this.tope < this.cartas.length) { this.zona.run(() => this.tope += 48); }
    }, { rootMargin: '1200px 0px' });
    this.observador.observe(el.nativeElement);
  }
  private pintarPorTandas(): void { this.tope = 24; }

  sugerir(t: string): void { this.sugerir$.next(t); }
  private recordar(q: string): void {
    this.recientes = [q, ...this.recientes.filter(r => r !== q)].slice(0, 8);
    localStorage.setItem('magic.recientes', JSON.stringify(this.recientes));
  }
  borrarRecientes(): void { this.recientes = []; localStorage.removeItem('magic.recientes'); }

  /** Al abrir una edición desde «Ediciones», la página se presenta como tu carpeta de esa edición. */
  carpeta: { code: string; nombre: string; icono: string; fecha: string; total: number; tengo: number | null } | null = null;
  marcarHuecos = true;

  private prepararCarpeta(q: string): void {
    const m = /^\s*e:([a-z0-9]{2,6})(\s+order:set)?\s*$/i.exec(q);
    if (!m) { this.carpeta = null; return; }
    const code = m[1].toLowerCase();
    if (this.carpeta?.code === code) { return; }
    this.carpeta = null;
    this.scryfallService.ediciones().subscribe(sets => {
      const e = sets.get(code);
      if (!e) { return; }
      this.carpeta = { code, nombre: e.name, icono: e.icon_svg_uri, fecha: e.released_at ?? '', total: e.printed_size ?? e.card_count ?? 0, tengo: null };
      if (!this.usuarios.logueado) { return; }
      this.copias.albumes().subscribe(as => {
        const coleccion = new Set(as.filter(a => a.tipo === 'album').map(a => a.id));
        this.copias.todas().subscribe(cs => this.copias.conCartas(cs.filter(c => coleccion.has(c.albumId))).subscribe(ls => {
          const nums = new Set(ls.filter(l => l.carta?.set === code && !/[★†]|^\D/.test(l.carta.collector_number)).map(l => l.carta.collector_number));
          if (this.carpeta?.code === code) { this.carpeta.tengo = Math.min(nums.size, this.carpeta.total || nums.size); this.marcarHuecos = nums.size > 0; }
        }));
      });
    });
  }

  /** Cartas de la edición: las que da la búsqueda (una por carta), para que cuadre con la cifra de resultados. */
  get totalCarpeta(): number { return this.total || this.carpeta?.total || 0; }
  get tengoCarpeta(): number { return Math.min(this.carpeta?.tengo ?? 0, this.totalCarpeta); }
  get porcentajeCarpeta(): number { return this.totalCarpeta && this.carpeta?.tengo != null ? Math.round(100 * this.tengoCarpeta / this.totalCarpeta) : 0; }

  tengo(carta: any): number { return this.usuarios.logueado ? this.copias.cuantas(carta.id, this.todasAlbumes) : 0; }

  /** El + de cada carta: con sesión, directo al álbum elegido; sin sesión, la puerta. */
  anadir(e: { carta: any; origen: HTMLElement }): void {
    if (!this.usuarios.logueado) {
      this.puerta.abrir({ carta: e.carta, accion: 'guardar', volver: '/carta/' + e.carta.id });
      return;
    }
    if (!this.destino) {
      this.copias.crearAlbum({ nombre: 'Mi colección' }).subscribe(a => {
        this.destinos = [a]; this.todasAlbumes = [a]; this.destino = a.id; this.cambiarDestino();
        this.anadir(e);
      });
      return;
    }
    this.volar(e.origen);
    this.copias.anadir(this.destino, e.carta).subscribe({
      next: () => {
        this.anadidas++;
        this.copias.todas().subscribe();
        this.aviso.mostrar(`${e.carta.printed_name || e.carta.name} en «${this.nombreDestino}»`, 1800);
      },
      error: () => this.aviso.mostrar('No se ha podido añadir. Inténtalo de nuevo.')
    });
  }

  /** Una copia de la carta vuela hasta la barra del álbum. */
  private volar(origen: HTMLElement): void {
    const barra = document.querySelector('.destino__icono') as HTMLElement | null;
    const img = origen?.querySelector('img') as HTMLImageElement | null;
    if (!barra || !img || matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
    const a = img.getBoundingClientRect(), b = barra.getBoundingClientRect();
    const fantasma = img.cloneNode() as HTMLImageElement;
    Object.assign(fantasma.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px',
      zIndex: '90', borderRadius: '4.75% / 3.5%', pointerEvents: 'none', boxShadow: '0 1rem 2rem rgb(0 0 0 / .6)' });
    document.body.appendChild(fantasma);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    fantasma.animate([
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(${dx * .5}px, ${dy * .5 - 80}px) scale(.55) rotate(-8deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(-16deg)`, opacity: .3 }
    ], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.then(() => {
      fantasma.remove();
      this.latido = true;
      setTimeout(() => this.latido = false, 450);
    });
  }

  ngOnInit(): void {
    this.cargarDestinos();
    // Nombres de cartas mientras escribes (solo texto suelto, sin filtros)
    this.sugerir$.pipe(debounceTime(220), distinctUntilChanged(), switchMap(t => {
      const nombre = t.trim();
      return nombre.length >= 3 && !/[:<>=]/.test(nombre) ? this.scryfallService.searchAutocomplete(encodeURIComponent(nombre)).pipe(catchError(() => of({ data: [] }))) : of({ data: [] });
    })).subscribe((r: any) => this.sugerencias = (r?.data ?? []).slice(0, 10));
    const guardada = localStorage.getItem('densidad');
    if (guardada === 'compacta' || guardada === 'comoda') { this.densidad = guardada; }

    this.scryfallService.ediciones().subscribe(m => { m.forEach((e, c) => this.nombresEdicion.set(c, e.name)); this.piezas = this.explicar(this.consulta).filter(p => !(p.que === 'Nombre' && !p.trozo)); });
    combineLatest([this.activatedRoute.paramMap, this.activatedRoute.queryParamMap]).subscribe(([params, qp]) => {
      this.pagina = Math.max(1, +(qp.get('p') ?? 1) || 1);
      const tipo = params.get('tipo');
      this.tipoBusqueda = ['cards', 'art', 'prints'].includes(tipo) ? tipo : 'cards';
      const txt = params.get('txt') ?? '';
      if (txt) {
        this.consultar(txt);
      } else {
        this.cartas = [];
        this.consulta = '';
        this.textoBuscado = '';
        this.piezas = [];
        this.sinResultados = false;
      }
    });
  }

  /** El campo grande lleva el nombre; los filtros activos se conservan al buscar de nuevo. */
  buscar(): void {
    const texto = [this.textoBuscado?.trim(), partirConsulta(this.consulta).filtros].filter(Boolean).join(' ');
    if (texto) {
      this.router.navigate(['buscar', this.tipoBusqueda, texto]);
    }
  }

  quitarFiltros(): void {
    const n = this.textoBuscado.trim();
    this.consulta = '';
    this.router.navigate(n ? ['buscar', this.tipoBusqueda, n] : ['buscar']);
  }

  probar(q: string): void {
    this.router.navigate(['buscar', this.tipoBusqueda, q]);
  }

  cambiarDensidad(): void {
    localStorage.setItem('densidad', this.densidad);
  }

  private explicar(q: string): Pieza[] {
    return q ? explicar(q, c => this.nombresEdicion.get(c) ?? c.toUpperCase()) : [];
  }

  /** Filtros más allá del nombre: con alguno, se muestra la leyenda. */
  get conFiltros(): boolean { return cuantosFiltros(this.consulta) > 0 || /order:/i.test(this.consulta); }

  abrirAvanzado(): void {
    this.avanzado.abrir([this.textoBuscado.trim(), partirConsulta(this.consulta).filtros].filter(Boolean).join(' '));
  }

  aplicarAvanzado(q: string): void { this.router.navigate(['buscar', this.tipoBusqueda, q]); }

  quitarPieza(p: Pieza): void {
    const resto = quitar(this.consulta, p).trim();
    if (resto) { this.aplicarAvanzado(resto); } else { this.router.navigate(['buscar']); }
  }

  // ---------- Paginación ----------

  get totalPaginas(): number { return Math.max(1, Math.ceil(this.total / this.porPagina)); }

  /** 1 … 4 5 [6] 7 8 … 20 */
  get paginas(): (number | null)[] {
    const n = this.totalPaginas, a = this.pagina, out: (number | null)[] = [];
    for (let i = 1; i <= n; i++) {
      if (i === 1 || i === n || Math.abs(i - a) <= 2) { out.push(i); }
      else if (out[out.length - 1] !== null) { out.push(null); }
    }
    return out;
  }

  get primera(): number { return (this.pagina - 1) * this.porPagina + 1; }
  get ultima(): number { return Math.min(this.total, this.pagina * this.porPagina); }

  irA(n: number | null): void {
    if (!n || n === this.pagina || n < 1 || n > this.totalPaginas) { return; }
    this.router.navigate([], { relativeTo: this.activatedRoute, queryParams: { p: n === 1 ? null : n }, queryParamsHandling: 'merge' });
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  private consultar(q: string): void {
    this.cargando = true;
    this.sinResultados = false;
    this.fallo = false;
    this.consulta = q;
    if (q.trim()) { this.recordar(q.trim()); }
    this.enEspanol = false;
    this.saturado = false;
    this.textoBuscado = partirConsulta(q).nombre;
    this.piezas = this.explicar(q).filter(p => !(p.que === 'Nombre' && !p.trozo));
    this.traducciones = [];
    this.delanteEs = [];
    this.palabraBuscada = null;
    this.prepararCarpeta(q);
    const nombreSuelto = partirConsulta(q).nombre;
    if (this.pagina === 1 && nombreSuelto && nombreSuelto.length >= 3 && this.prefs.valor.espanol && !/lang:/i.test(q)) {
      // A la vez, en español: si un nombre impreso en español coincide, se ofrece el original sin tapar los resultados
      this.scryfallService.search(q + ' lang:es', { unique: 'cards', page: 1 }).subscribe({
        next: r => {
          if (this.consulta !== q) { return; }
          const vistos = new Set<string>();
          const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          const buscado = llano(nombreSuelto);
          // Primero la que se llama exactamente así, luego las que empiezan así, luego el resto
          const peso = (c: any) => llano(c.printed_name ?? '') === buscado ? 0 : llano(c.printed_name ?? '').startsWith(buscado) ? 1 : 2;
          // Las que en español llevan esa palabra encabezan la rejilla («rayo» → Rayo, Rayo de calor…)
          const palabra = new RegExp('(^|[^a-z0-9])' + buscado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
          this.palabraBuscada = q.trim() === nombreSuelto.trim() ? palabra : null;
          const ordenadas = (r.data as any[]).sort((a, b2) => peso(a) - peso(b2));
          this.delanteEs = ordenadas.filter(c => palabra.test(llano(c.printed_name ?? '')) && !vistos.has(c.oracle_id) && vistos.add(c.oracle_id)).slice(0, 12);
          this.traducciones = ordenadas.filter(c => c.printed_name && c.printed_name.toLowerCase() !== c.name.toLowerCase()
            && !vistos.has(c.oracle_id) && vistos.add(c.oracle_id)).slice(0, 4)
            .map(c => ({ es: c.printed_name, en: c.name, id: c.id }));
          this.encabezar();
        },
        error: () => {}
      });
    }
    this.scryfallService.search(q, { unique: this.tipoBusqueda, page: this.pagina }).subscribe({
      next: r => this.mostrar(r),
      error: err => {
        // Sin resultados con un nombre suelto: quizá está en español
        const nombre = partirConsulta(q).nombre;
        if (err.status === 404 && nombre && this.prefs.valor.espanol && !/lang:/i.test(q)) {
          this.traducciones = [];
          this.scryfallService.search(q + ' lang:es', { unique: 'cards', page: this.pagina }).subscribe({
            next: r => { this.enEspanol = true; this.mostrar(r); },
            error: () => this.vacio(404)
          });
          return;
        }
        this.vacio(err.status);
      }
    });
  }

  /** Cartas cuyo nombre en español lleva la palabra buscada: van delante. */
  private delanteEs: any[] = [];
  /** Si se buscó solo un nombre: la palabra, para dejar al final las inglesas que la llevan a mitad de palabra. */
  private palabraBuscada: RegExp | null = null;

  /**
   * En la primera página: delante, las cartas que en español llevan la palabra; después, las inglesas
   * que la llevan como palabra; al final, las que solo la llevan dentro de otra («rayo» en «Gray Ogre»).
   */
  private encabezar(): void {
    const delante = this.delanteEs;
    if (!delante.length || this.cargando || this.enEspanol || this.pagina !== 1) { return; }
    const ids = new Set(delante.map(c => c.oracle_id));
    let resto = this.cartas.filter((c: any) => !ids.has(c.oracle_id));
    this.total += delante.length - (this.cartas.length - resto.length);
    const p = this.palabraBuscada;
    if (p) {
      const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const entera = (c: any) => p.test(llano(c.name ?? ''));
      resto = [...resto.filter(entera), ...resto.filter(c => !entera(c))];
    }
    this.cartas = [...delante as Carta[], ...resto];
    this.delanteEs = [];
  }

  private mostrar(r: any): void {
    this.cartas = r.data as Carta[];
    this.total = r.total_cards ?? this.cartas.length;
    this.hayMas = !!r.has_more;
    this.cargando = false;
    this.encabezar();
    this.pintarPorTandas();
  }

  private vacio(status: number): void {
    this.cartas = [];
    this.total = 0;
    this.hayMas = false;
    this.cargando = false;
    if (status === 404) { this.sinResultados = true; } else if (status === 429) { this.saturado = true; this.fallo = true; } else { this.fallo = true; }
  }
}
