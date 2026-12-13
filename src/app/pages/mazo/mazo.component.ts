import { Nivel, estimarNivel } from 'src/app/core/models/nivel';
import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of, concat, EMPTY, Observable } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, toArray } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { ListasService } from 'src/app/core/services/data/listas.service';
import { leerListaCompleta } from 'src/app/core/models/listas';
import { AlbumInfo, Copia, Zona, precio } from 'src/app/core/models/copia';
import { Formato, formato, FORMATOS_MAZO } from 'src/app/core/models/formatos';
import { Aviso, GRUPOS, LineaMazo, grupoDe, validar, puedeSerComandante } from 'src/app/core/models/validador';

interface Fila { nombre: string; carta: any; lineas: LineaMazo[]; cantidad: number; tienes: number; problema: boolean; artes: number; zona: Zona; }
interface Hueco { linea: LineaMazo; i: number; }

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-mazo',
  templateUrl: './mazo.component.html',
  styleUrls: ['./mazo.component.css']
})
export class MazoComponent implements OnInit {

  @ViewChild('manoD') manoDlg!: ElementRef<HTMLDialogElement>;
  @ViewChild('pegar') pegar!: ElementRef<HTMLDialogElement>;
  @ViewChild('artes') artesDlg!: ElementRef<HTMLDialogElement>;
  @ViewChild('duplicar') duplicarDlg!: ElementRef<HTMLDialogElement>;

  readonly formatos = FORMATOS_MAZO;
  copiaNombre = '';
  copiaFormato = 'libre';
  copiaBanquillo = true;
  duplicando = false;
  verAyudaLista = false;

  // Selector de artes
  artesFila: Fila | null = null;
  huecos: Hueco[] = [];
  hueco = 0;
  impresiones: any[] = [];
  cargandoArtes = false;
  todasEdiciones = false;
  aplicando = false;
  private trasCambio: string | null = null;

  id = 0;
  mazo: AlbumInfo | null = null;
  f: Formato = formato('libre');
  lineas: LineaMazo[] = [];
  cargando = true;
  avisos: Aviso[] = [];
  verAvisos = false;
  /** Cartas en la colección del usuario por nombre (cualquier impresión, solo álbumes). */
  private enColeccion = new Map<string, number>();

  // Añadir una carta
  busqueda = '';
  sugerencias: string[] = [];
  zonaNueva: Zona = 'principal';
  private escribir = new Subject<string>();
  marcada = -1;

  // Visor
  visor: any = null;

  // Pegar lista
  textoLista = '';
  leyendo = false;
  noEncontradas: string[] = [];

  readonly zonas: { valor: Zona; nombre: string }[] = [
    { valor: 'principal', nombre: 'Principal' }, { valor: 'banquillo', nombre: 'Banquillo' },
    { valor: 'comandante', nombre: 'Comandante' }, { valor: 'companero', nombre: 'Compañero' },
  ];

  constructor(
    private copias: CopiasService,
    private scryfall: ScryfallService,
    private ruta: ActivatedRoute,
    private router: Router,
    public tinte: TinteService,
    private aviso: AvisoService,
    private listas: ListasService,
    private prefs: PreferenciasService
  ) { }

  /** Nivel (bracket) de Commander estimado, con la lista oficial de Game Changers. */
  nivel: Nivel | null = null;
  verNivel = false;
  private gameChangers: Set<string> | null = null;

  /** Nombre impreso en español de cada carta del mazo (si se imprimió en español y así lo prefiere el usuario). */
  nombresEs = new Map<string, string>();
  nombreEs(carta: any): string | null { return carta?.oracle_id ? this.nombresEs.get(carta.oracle_id) ?? null : null; }
  private traducirNombres(): void {
    if (!this.prefs.valor.espanol) { return; }
    const oracles = this.lineas.map(l => l.carta?.oracle_id).filter((o: string) => o && !this.nombresEs.has(o));
    if (!oracles.length) { return; }
    this.scryfall.enEspanol(oracles).subscribe(m => {
      m.forEach((c, o) => { if (c.printed_name && c.printed_name !== c.name) { this.nombresEs.set(o, c.printed_name); } });
    });
  }

  ngOnInit(): void {
    this.ruta.paramMap.subscribe(p => { this.id = +p.get('id')!; this.cargar(); });
    this.escribir.pipe(
      debounceTime(160), distinctUntilChanged(),
      switchMap(t => t.trim().length < 2 ? of({ data: [] }) : this.scryfall.searchAutocomplete(encodeURIComponent(t.trim())).pipe(catchError(() => of({ data: [] }))))
    ).subscribe((r: any) => { this.sugerencias = (r.data ?? []).slice(0, 8); this.marcada = this.sugerencias.length ? 0 : -1; });
  }

  get zonasDelFormato() {
    return this.zonas.filter(z => z.valor === 'principal' || (z.valor === 'banquillo' && this.f.banquillo > 0)
      || (z.valor === 'comandante' && this.f.comandante) || (z.valor === 'companero' && !this.f.comandante && this.f.banquillo > 0));
  }

  cargar(despues?: () => void): void {
    this.copias.album(this.id).subscribe(a => {
      if (a.tipo !== 'mazo') { this.router.navigate(['/album', a.id], { replaceUrl: true }); return; }
      this.mazo = a; this.f = formato(a.formato);
      this.copias.copiasDeAlbum(this.id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        this.lineas = ls; this.recalcular(); this.cargando = false; despues?.(); this.traducirNombres();
        if (this.f.comandante && !this.gameChangers) { this.scryfall.gameChangers().subscribe({ next: gc => { this.gameChangers = gc; this.recalcular(); }, error: () => {} }); }
        if (!this.visor) { this.visor = (this.en('comandante')[0] ?? this.lineas[0])?.carta ?? null; this.teñir(); }
      }));
    });
    this.copias.albumes().subscribe(as => {
      const albumes = new Set(as.filter(a => a.tipo === 'album').map(a => a.id));
      this.copias.todas().subscribe(cs => {
        this.enColeccion.clear();
        for (const c of cs) {
          if (!albumes.has(c.albumId) || !c.nombre) { continue; }
          this.enColeccion.set(c.nombre, (this.enColeccion.get(c.nombre) ?? 0) + c.cantidad);
        }
        this.recalcular();
      });
    });
  }

  /** Todo lo que pinta la página se calcula aquí, una vez por cambio, no en cada ciclo de detección. */
  vista: { zona: { valor: Zona; nombre: string }; n: number; grupos: { grupo: string; filas: Fila[]; n: number }[] }[] = [];
  curva: { cmc: string; n: number }[] = [];
  curvaMax = 1;
  colores: { c: string; n: number }[] = [];
  valor = 0;
  faltanTotal = 0;
  total = 0;

  private recalcular(): void {
    this.calcularEstadisticas();
    this.avisos = validar(this.lineas, this.f);
    this.nivel = this.f.comandante && this.gameChangers && this.lineas.length && !/brawl/.test(this.f.clave)
      ? estimarNivel(this.lineas.filter(l => l.copia.zona !== 'banquillo').map(l => l.carta), this.gameChangers) : null;
    this.total = this.suma(this.en('principal')) + (this.f.comandante ? this.suma(this.en('comandante')) : 0);
    this.vista = this.zonas.map(zona => ({ zona, n: this.suma(this.en(zona.valor)), grupos: this.filas(zona.valor) })).filter(v => v.n > 0);
    this.curva = this.calcularCurva();
    this.curvaMax = Math.max(1, ...this.curva.map(c => c.n));
    this.colores = this.calcularColores();
    this.valor = this.copias.valor(this.lineas).total;
    this.faltanTotal = [...new Set(this.lineas.map(l => l.carta.name))].reduce((s, n) => {
      const necesito = this.lineas.filter(l => l.carta.name === n).reduce((a, l) => a + l.copia.cantidad, 0);
      return s + Math.max(0, necesito - this.tienes(n));
    }, 0);
  }

  private teñir(): void { if (this.visor) { this.tinte.set(this.tinte.deCarta(this.visor)); } }

  en(z: string): LineaMazo[] { return this.lineas.filter(l => l.copia.zona === z); }
  suma(ls: LineaMazo[]): number { return ls.reduce((n, l) => n + l.copia.cantidad, 0); }

  get objetivo(): number { return this.f.maximo ?? this.f.minimo; }
  /** Sin comandante en un formato que lo pide: la primera carta del mazo que podría serlo, para proponerla. */
  get candidatoComandante(): Fila | null {
    if (!this.f?.comandante || this.vista.some(z => z.zona.valor === 'comandante' && z.n > 0)) { return null; }
    const brawl = /brawl/.test(this.f.clave);
    for (const z of this.vista) {
      if (z.zona.valor !== 'principal') { continue; }
      for (const g of z.grupos) { const c = g.filas.find(fl => puedeSerComandante(fl.carta, brawl)); if (c) { return c; } }
    }
    return null;
  }

  get primerError(): string { return this.avisos.find(a => a.gravedad === 'error')?.texto ?? ''; }
  get errores(): number { return this.avisos.filter(a => a.gravedad === 'error').length; }
  get estado(): 'vacio' | 'incompleto' | 'legal' | 'ilegal' {
    if (!this.lineas.length) { return 'vacio'; }
    if (this.errores) { return 'ilegal'; }
    return this.avisos.length ? 'incompleto' : 'legal';
  }
  get progreso(): number { return this.objetivo ? Math.min(1, this.total / this.objetivo) : 1; }

  /** Las cartas con problemas, para marcarlas en la lista. */
  private get conProblema(): Set<string> { return new Set(this.avisos.flatMap(a => a.cartas ?? [])); }

  private nombreReal(c: any): string { return c.name; }

  private filas(z: string): { grupo: string; filas: Fila[]; n: number }[] {
    const problemas = this.conProblema;
    const porNombre = new Map<string, Fila>();
    for (const l of this.en(z)) {
      const n = this.nombreReal(l.carta);
      const f = porNombre.get(n) ?? { nombre: n, carta: l.carta, lineas: [], cantidad: 0, tienes: this.tienes(n), problema: problemas.has(n), artes: 0, zona: z as Zona };
      f.lineas.push(l); f.cantidad += l.copia.cantidad; porNombre.set(n, f);
    }
    for (const f of porNombre.values()) { f.artes = new Set(f.lineas.map(l => l.carta.illustration_id ?? l.carta.card_faces?.[0]?.illustration_id ?? l.carta.id)).size; }
    const filas = [...porNombre.values()];
    if (z !== 'principal') { return filas.length ? [{ grupo: '', filas, n: filas.reduce((s, f) => s + f.cantidad, 0) }] : []; }
    return GRUPOS.map(g => {
      const fs = filas.filter(f => grupoDe(f.carta) === g).sort((a, b) => (a.carta.cmc ?? 0) - (b.carta.cmc ?? 0) || a.nombre.localeCompare(b.nombre));
      return { grupo: g, filas: fs, n: fs.reduce((s, f) => s + f.cantidad, 0) };
    }).filter(g => g.filas.length);
  }

  tienes(nombre: string): number { return this.enColeccion.get(nombre) ?? 0; }

  /** Curva de maná del principal, sin tierras, de 0 a 7+. */
  private calcularCurva(): { cmc: string; n: number }[] {
    const c = Array.from({ length: 8 }, (_, i) => ({ cmc: i === 7 ? '7+' : String(i), n: 0 }));
    for (const l of [...this.en('principal'), ...this.en('comandante')]) {
      if (grupoDe(l.carta) === 'Tierras') { continue; }
      c[Math.min(7, Math.floor(l.carta.cmc ?? 0))].n += l.copia.cantidad;
    }
    return c;
  }

  /** Reparto de colores por símbolos de maná en los costes. */
  private calcularColores(): { c: string; n: number }[] {
    const cuenta: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    for (const l of this.lineas) {
      const coste = l.carta.mana_cost ?? l.carta.card_faces?.map((f: any) => f.mana_cost).join('') ?? '';
      for (const m of coste.match(/\{[^}]+\}/g) ?? []) {
        for (const k of Object.keys(cuenta)) { if (m.includes(k)) { cuenta[k] += l.copia.cantidad; } }
      }
    }
    const total = Object.values(cuenta).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(cuenta).filter(([, n]) => n).map(([c, n]) => ({ c, n: n / total }));
  }


  ver(carta: any): void { this.visor = carta; this.teñir(); }

  imagen(c: any): string { return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal ?? ''; }
  precioFila(f: Fila): number | null {
    const ps = f.lineas.map(l => precio(l.carta, l.copia.acabado));
    return ps.some(p => p != null) ? f.lineas.reduce((s, l, i) => s + (ps[i] ?? 0) * l.copia.cantidad, 0) : null;
  }

  // ---------- Cambios ----------

  /** Suma o resta una copia a la fila; la resta sale de la última línea. */
  sumar(f: Fila, n: number): void {
    const l = f.lineas[f.lineas.length - 1];
    const nueva = l.copia.cantidad + n;
    l.copia.cantidad = Math.max(0, nueva);
    if (nueva <= 0) { this.lineas = this.lineas.filter(x => x !== l); }
    this.recalcular();
    this.copias.editar(l.copia.id, { cantidad: Math.max(0, nueva) }).subscribe({
      next: () => {
        if (nueva > 0) { return; }
        // Al quitar la última copia de una impresión, se puede deshacer
        const c = l.copia;
        this.aviso.conDeshacer(`${f.nombre} fuera del mazo`, () => this.copias.lote(this.id, [{
          scryfallId: c.scryfallId, nombre: c.nombre ?? l.carta.name, oracleId: c.oracleId, cantidad: 1, zona: c.zona, acabado: c.acabado
        } as Partial<Copia>]).subscribe(() => this.cargar(() => this.aviso.mostrar(`${f.nombre} ha vuelto`))));
      },
      error: () => { this.aviso.mostrar('No se ha podido guardar.'); this.cargar(); }
    });
  }

  /** El desplegable de zona de cada fila: «todas a X» o «una a X». */
  moverDesde(f: Fila, valor: string): void {
    const [cuantas, zona] = valor.split(':') as ['todas' | 'una', Zona];
    if (zona === f.zona) { return; }
    if (cuantas === 'una' && f.cantidad > 1) { this.moverUna(f, zona); } else { this.mover(f, zona); }
  }

  mover(f: Fila, zona: Zona, deshacible = true): void {
    const antes = f.zona;
    const ops = f.lineas.map(l => { l.copia.zona = zona; return this.copias.editar(l.copia.id, { zona }); });
    this.recalcular();
    concat(...ops).pipe(toArray()).subscribe({
      next: () => {
        const nombre = this.zonas.find(z => z.valor === zona)?.nombre.toLowerCase();
        if (deshacible) {
          this.aviso.conDeshacer(`${f.nombre} en ${nombre}`, () => { const g = this.filaDe(f.nombre, zona); if (g) { this.mover(g, antes, false); } });
        }
      },
      error: () => { this.aviso.mostrar('No se ha podido mover.'); this.cargar(); }
    });
  }

  /** Pasa una sola copia a otra zona (p. ej. 1 de 4 al banquillo). */
  // Notas por carta (se guardan en la primera línea de la fila)
  notaEditando: Fila | null = null;
  /** En móvil, la fila con los mandos (− + zona) a la vista. */
  abierta: Fila | null = null;
  notaTexto = '';
  notaDe(f: Fila): string { return f.lineas.find(l => l.copia.nota)?.copia.nota ?? ''; }
  editarNota(f: Fila): void { this.notaEditando = f; this.notaTexto = this.notaDe(f); }
  guardarNota(f: Fila, texto: string): void {
    if (this.notaEditando !== f) { return; }
    this.notaEditando = null;
    const nota = texto.trim().slice(0, 140);
    if (nota === this.notaDe(f)) { return; }
    const conNota = f.lineas.filter(l => l.copia.nota);
    const l = f.lineas[0];
    // Una sola nota por fila: se quita de las otras líneas si la tenían
    conNota.filter(x => x !== l).forEach(x => { x.copia.nota = null; this.copias.editar(x.copia.id, { nota: '' }).subscribe(); });
    const antes = l.copia.nota ?? '';
    l.copia.nota = nota || null;
    this.copias.editar(l.copia.id, { nota }).subscribe({
      next: () => this.aviso.mostrar(nota ? `Nota guardada en ${f.nombre}` : `Nota quitada de ${f.nombre}`),
      error: () => { l.copia.nota = antes || null; this.aviso.mostrar('No se ha podido guardar la nota.'); }
    });
  }

  moverUna(f: Fila, zona: Zona): void {
    const l = f.lineas[f.lineas.length - 1];
    const op = l.copia.cantidad > 1 ? this.copias.editar(l.copia.id, { zona, separar: 1 } as any) : this.copias.editar(l.copia.id, { zona });
    op.subscribe({
      next: () => this.cargar(() => {
        const nombre = this.zonas.find(z => z.valor === zona)?.nombre.toLowerCase();
        this.aviso.conDeshacer(`Una ${f.nombre} en ${nombre}`, () => { const g = this.filaDe(f.nombre, zona); if (g) { this.moverUna(g, f.zona); } });
      }),
      error: () => this.aviso.mostrar('No se ha podido mover.')
    });
  }

  private filaDe(nombre: string, zona: Zona): Fila | null {
    for (const v of this.vista) { if (v.zona.valor !== zona) { continue; } for (const g of v.grupos) { const f = g.filas.find(x => x.nombre === nombre); if (f) { return f; } } }
    return null;
  }

  buscarCarta(): void { this.escribir.next(this.busqueda); }

  teclaBusqueda(e: KeyboardEvent): void {
    if (!this.sugerencias.length) { return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); this.marcada = (this.marcada + 1) % this.sugerencias.length; }
    if (e.key === 'ArrowUp') { e.preventDefault(); this.marcada = (this.marcada - 1 + this.sugerencias.length) % this.sugerencias.length; }
    if (e.key === 'Escape') { this.sugerencias = []; }
  }

  anadirBuscada(): void {
    const nombre = this.sugerencias[this.marcada] ?? this.busqueda.trim();
    if (nombre) { this.anadirNombre(nombre); }
  }

  anadirNombre(nombre: string): void {
    this.sugerencias = []; this.busqueda = '';
    this.scryfall.porNombres([{ name: nombre }]).subscribe(r => {
      const carta = r.data[0];
      if (!carta) { this.aviso.mostrar(`No encontramos «${nombre}»`); return; }
      // Una carta ya en el mazo suma en su misma zona
      const existente = this.lineas.find(l => l.carta.name === carta.name && l.copia.zona === this.zonaNueva);
      const zona: Zona = this.f.comandante && !this.en('comandante').length && puedeSerComandante(carta, /brawl/.test(this.f.clave)) && this.zonaNueva === 'principal' && !this.lineas.length ? 'comandante' : this.zonaNueva;
      this.copias.anadir(this.id, existente?.carta ?? carta, { zona }).subscribe(c => {
        if (existente && existente.copia.id === c.id) { existente.copia.cantidad = c.cantidad; }
        else { this.lineas = [...this.lineas, { copia: c, carta: existente?.carta ?? carta }]; }
        this.recalcular(); this.ver(carta);
        this.aviso.mostrar(zona === 'comandante' ? `${carta.name} es tu comandante` : `${carta.name} añadida`, 1600);
      });
    });
  }

  abrirPegar(): void { this.noEncontradas = []; this.pegar.nativeElement.showModal(); }

  importarLista(): void {
    if (!this.textoLista.trim()) { return; }
    this.leyendo = true;
    this.listas.importar(this.id, this.textoLista).subscribe({
      next: r => {
        this.leyendo = false;
        this.noEncontradas = r.noEncontradas;
        if (r.anadidas) { this.aviso.mostrar(`${r.anadidas} cartas añadidas desde ${r.formato === 'Lista' ? 'la lista' : r.formato}`); this.cargar(); }
        if (!r.noEncontradas.length) { this.pegar.nativeElement.close(); this.textoLista = ''; }
        else {
          // En el cuadro quedan solo las que faltan, para corregirlas sin duplicar lo ya añadido
          const fallidas = new Set(r.noEncontradas);
          this.textoLista = leerListaCompleta(this.textoLista).lineas.filter(l => fallidas.has(l.nombre))
            .map(l => `${l.cantidad} ${l.nombre}${l.set ? ` (${l.set.toUpperCase()})${l.numero ? ' ' + l.numero : ''}` : ''}`).join('\n');
        }
      },
      error: () => { this.leyendo = false; this.aviso.mostrar('No podemos consultar el catálogo de cartas ahora mismo. Inténtalo en un momento.'); }
    });
  }

  /** Lo que falta para montar el mazo físico va a una lista de deseos «Para …». */
  enviarADeseos(): void {
    const faltan = new Map<string, { carta: any; n: number }>();
    for (const l of this.lineas) {
      const e = faltan.get(l.carta.name) ?? { carta: l.carta, n: 0 };
      e.n += l.copia.cantidad; faltan.set(l.carta.name, e);
    }
    const copias = [...faltan.values()].map(e => ({ ...e, n: e.n - this.tienes(e.carta.name) })).filter(e => e.n > 0)
      .map(e => ({ scryfallId: e.carta.id, nombre: e.carta.name, oracleId: e.carta.oracle_id, cantidad: e.n }));
    if (!copias.length) { this.aviso.mostrar('Ya tienes todas las cartas de este mazo'); return; }
    const nombre = `Para ${this.mazo?.nombre}`;
    this.copias.albumes().subscribe(as => {
      const lista = as.find(a => a.tipo === 'deseos' && a.nombre === nombre);
      const seguir = (destino: AlbumInfo) => this.copias.lote(destino.id, copias).subscribe(() => {
        this.aviso.mostrar(`${copias.reduce((s, c) => s + c.cantidad, 0)} cartas apuntadas en «${destino.nombre}»`);
      });
      if (lista) { seguir(lista); } else { this.copias.crearAlbum({ nombre, tipo: 'deseos' }).subscribe(seguir); }
    });
  }

  private bloque(z: string, linea: (l: LineaMazo) => string): string { return this.en(z).map(linea).join('\n'); }
  private arena = (l: LineaMazo) => `${l.copia.cantidad} ${l.carta.name} (${(l.carta.set ?? '').toUpperCase()}) ${l.carta.collector_number}${l.copia.acabado === 'foil' ? ' *F*' : ''}`;

  /** Texto con edición y número: lo leen Arena, Moxfield, Archidekt y esta misma web. */
  textoArena(): string {
    const partes: string[] = [];
    if (this.en('comandante').length) { partes.push('Commander\n' + this.bloque('comandante', this.arena)); }
    if (this.en('companero').length) { partes.push('Companion\n' + this.bloque('companero', this.arena)); }
    partes.push((partes.length ? 'Deck\n' : '') + this.bloque('principal', this.arena));
    if (this.en('banquillo').length) { partes.push('Sideboard\n' + this.bloque('banquillo', this.arena)); }
    return partes.join('\n\n');
  }

  copiarLista(): void {
    navigator.clipboard.writeText(this.textoArena()).then(() => this.aviso.mostrar('Lista copiada. Pégala en Arena, Moxfield o donde quieras.'));
  }

  verExportar = false;
  verMas = false;
  /** Lista de texto o montones de cartas por tipo; se recuerda. */
  modo: 'lista' | 'montones' = (localStorage.getItem('magic.mazo.modo') as any) === 'montones' ? 'montones' : 'lista';
  guardarModo(): void { localStorage.setItem('magic.mazo.modo', this.modo); }
  /** Descarga la lista en el formato de cada programa. */
  exportar(tipo: 'arena' | 'mtgo' | 'cockatrice' | 'xmage' | 'csv'): void {
    this.verExportar = false;
    const nombre = (this.mazo?.nombre ?? 'mazo').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'mazo';
    const principal = [...this.en('comandante'), ...this.en('companero'), ...this.en('principal')];
    const sumados = (ls: LineaMazo[]) => {
      const m = new Map<string, number>();
      for (const l of ls) { m.set(l.carta.name, (m.get(l.carta.name) ?? 0) + l.copia.cantidad); }
      return [...m];
    };
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    let texto = '', ext = 'txt', mime = 'text/plain';
    if (tipo === 'arena') { texto = this.textoArena(); }
    if (tipo === 'mtgo') {
      // MTGO: principal, línea en blanco y banquillo; solo nombres
      texto = sumados(principal).map(([n, c]) => `${c} ${n}`).join('\r\n');
      const sb = sumados(this.en('banquillo'));
      if (sb.length) { texto += '\r\n\r\n' + sb.map(([n, c]) => `${c} ${n}`).join('\r\n'); }
    }
    if (tipo === 'cockatrice') {
      ext = 'cod'; mime = 'application/xml';
      const zona = (n: string, ls: LineaMazo[]) => `  <zone name="${n}">\n${sumados(ls).map(([x, c]) => `    <card number="${c}" name="${esc(x)}"/>`).join('\n')}\n  </zone>`;
      texto = `<?xml version="1.0" encoding="UTF-8"?>\n<cockatrice_deck version="1">\n  <deckname>${esc(nombre)}</deckname>\n${zona('main', principal)}\n${zona('side', this.en('banquillo'))}\n</cockatrice_deck>\n`;
    }
    if (tipo === 'xmage') {
      ext = 'dck';
      const linea = (pre: string) => (l: LineaMazo) => `${pre}${l.copia.cantidad} [${(l.carta.set ?? '').toUpperCase()}:${l.carta.collector_number}] ${l.carta.name}`;
      texto = [`NAME:${nombre}`, ...principal.map(linea('')), ...this.en('banquillo').map(linea('SB: '))].join('\n');
    }
    if (tipo === 'csv') {
      ext = 'csv'; mime = 'text/csv';
      const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      texto = ['Cantidad,Nombre,Edicion,Numero,Acabado,Zona', ...this.lineas.map(l =>
        [l.copia.cantidad, q(l.carta.name), (l.carta.set ?? '').toUpperCase(), q(l.carta.collector_number), l.copia.acabado, l.copia.zona].join(','))].join('\n');
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: mime + ';charset=utf-8' }));
    a.download = `${nombre}.${ext}`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Mano de prueba ----------
  biblioteca: any[] = [];
  mano: any[] = [];
  mulligans = 0;
  turno = 0;

  abrirMano(): void { this.nuevaMano(true); this.manoDlg.nativeElement.showModal(); }

  /** Baraja el principal (sin comandante) y roba siete. */
  nuevaMano(reiniciar = false): void {
    if (reiniciar) { this.mulligans = 0; } else { this.mulligans++; }
    this.turno = 0;
    this.biblioteca = this.en('principal').flatMap(l => Array.from({ length: l.copia.cantidad }, () => l.carta));
    for (let i = this.biblioteca.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.biblioteca[i], this.biblioteca[j]] = [this.biblioteca[j], this.biblioteca[i]];
    }
    this.mano = this.biblioteca.splice(0, 7);
  }

  robar(): void { const c = this.biblioteca.shift(); if (c) { this.mano = [...this.mano, c]; this.turno++; } }

  get tierrasEnMano(): number { return this.mano.filter(c => grupoDe(c) === 'Tierras').length; }

  // ---------- Estadísticas ----------
  tipos: { grupo: string; n: number }[] = [];
  masCaras: { nombre: string; precio: number }[] = [];

  private calcularEstadisticas(): void {
    const m = new Map<string, number>();
    for (const l of [...this.en('principal'), ...this.en('comandante')]) { const g = grupoDe(l.carta); m.set(g, (m.get(g) ?? 0) + l.copia.cantidad); }
    this.tipos = GRUPOS.filter(g => m.get(g)).map(g => ({ grupo: g, n: m.get(g)! }));
    const porNombre = new Map<string, number>();
    for (const l of this.lineas) {
      const p = precio(l.carta, l.copia.acabado);
      if (p != null) { porNombre.set(l.carta.name, Math.max(porNombre.get(l.carta.name) ?? 0, p)); }
    }
    this.masCaras = [...porNombre].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([nombre, precio]) => ({ nombre, precio }));
  }

  // ---------- Formato y copias del mazo ----------

  cambiarFormato(clave: string): void {
    if (!this.mazo || clave === this.mazo.formato) { return; }
    this.copias.editarAlbum(this.id, { formato: clave } as any).subscribe({
      next: a => { this.mazo = { ...this.mazo!, ...a, formato: clave }; this.f = formato(clave); this.recalcular(); this.aviso.mostrar(`Ahora es un mazo de ${this.f.nombre}`); },
      error: () => this.aviso.mostrar('No se ha podido cambiar el formato.')
    });
  }

  abrirDuplicar(): void {
    this.copiaNombre = `${this.mazo?.nombre} (copia)`;
    this.copiaFormato = this.f.clave; this.copiaBanquillo = true;
    this.duplicarDlg.nativeElement.showModal();
  }

  /** Crea un mazo nuevo con las mismas cartas, ilustraciones incluidas, quizá en otro formato. */
  confirmarDuplicar(): void {
    const nombre = this.copiaNombre.trim(); if (!nombre || this.duplicando) { return; }
    const destino = formato(this.copiaFormato);
    this.duplicando = true;
    const copias = this.lineas
      .filter(l => this.copiaBanquillo || l.copia.zona !== 'banquillo')
      .map(l => ({ scryfallId: l.copia.scryfallId, nombre: l.copia.nombre ?? l.carta.name, oracleId: l.copia.oracleId, cantidad: l.copia.cantidad,
        acabado: l.copia.acabado, estado: l.copia.estado, idioma: l.copia.idioma,
        zona: (l.copia.zona === 'comandante' && !destino.comandante ? 'principal' : l.copia.zona === 'banquillo' && destino.banquillo === 0 ? 'principal' : l.copia.zona) as Zona }));
    this.copias.crearAlbum({ nombre, tipo: 'mazo', formato: destino.clave, descripcion: `Basado en «${this.mazo?.nombre}»` }).subscribe({
      next: nuevo => this.copias.lote(nuevo.id, copias).subscribe(() => {
        this.duplicando = false; this.duplicarDlg.nativeElement.close();
        this.aviso.mostrar(`«${nombre}» creado`);
        this.visor = null;
        this.router.navigate(['/mazo', nuevo.id]);
      }),
      error: () => { this.duplicando = false; this.aviso.mostrar('No se ha podido duplicar el mazo.'); }
    });
  }

  // ---------- Artes: cada copia con su ilustración ----------

  abrirArtes(f: Fila): void {
    this.artesFila = f; this.hueco = 0; this.calcularHuecos();
    this.cargarImpresiones();
    this.artesDlg.nativeElement.showModal();
  }

  private calcularHuecos(): void {
    this.huecos = (this.artesFila?.lineas ?? []).flatMap(linea => Array.from({ length: linea.copia.cantidad }, (_, i) => ({ linea, i })));
    this.hueco = Math.min(this.hueco, Math.max(0, this.huecos.length - 1));
  }

  cargarImpresiones(): void {
    const c = this.artesFila?.carta; if (!c) { return; }
    const oracle = c.oracle_id ?? c.card_faces?.[0]?.oracle_id;
    this.cargandoArtes = true; this.impresiones = [];
    this.scryfall.search(`oracleid:${oracle} game:paper -is:oversized -border:silver -border:gold -set_type:memorabilia order:released`, { unique: this.todasEdiciones ? 'prints' : 'art' } as any).subscribe({
      next: r => { this.impresiones = r.data; this.cargandoArtes = false; },
      error: () => { this.cargandoArtes = false; }
    });
  }

  /** Tras cambiar algo, recarga el mazo y vuelve a enlazar la fila abierta. */
  private refrescarArtes(): void {
    const nombre = this.artesFila?.nombre, zona = this.artesFila?.zona;
    this.cargar(() => {
      const f = this.vista.flatMap(v => v.grupos.flatMap(g => g.filas)).find(x => x.nombre === nombre && x.zona === zona);
      if (f) {
        this.artesFila = f; this.calcularHuecos();
        // Tras elegir un arte, marca la siguiente copia que aún no lo tiene
        if (this.trasCambio) {
          const i = this.huecos.findIndex(h => h.linea.carta.id !== this.trasCambio);
          if (i >= 0) { this.hueco = i; }
          this.trasCambio = null;
        }
      }
      this.aplicando = false;
    });
  }

  private ejecutar(ops: Observable<any>[], aviso: string): void {
    if (!ops.length) { return; }
    this.aplicando = true;
    concat(...ops).pipe(toArray()).subscribe({
      next: () => { this.aviso.mostrar(aviso, 1600); this.refrescarArtes(); },
      error: () => { this.aviso.mostrar('No se ha podido cambiar el arte.'); this.refrescarArtes(); }
    });
  }

  /** La impresión elegida va a la copia marcada; luego se marca la siguiente. */
  elegirArte(impresion: any): void {
    const h = this.huecos[this.hueco];
    if (!h || h.linea.carta.id === impresion.id || this.aplicando) { return; }
    this.trasCambio = impresion.id;
    this.ejecutar([this.copias.editar(h.linea.copia.id, { impresion: impresion.id, separar: 1 } as any)], `Copia ${this.hueco + 1}: ${impresion.set_name}`);
  }

  arteParaTodas(impresion: any): void {
    const ops = (this.artesFila?.lineas ?? []).filter(l => l.carta.id !== impresion.id).map(l => this.copias.editar(l.copia.id, { impresion: impresion.id } as any));
    this.ejecutar(ops, `Todas las copias con el arte de ${impresion.set_name}`);
  }

  /** Reparte ilustraciones distintas entre las copias, de la más reciente hacia atrás. */
  variarArtes(): void {
    const artes: any[] = [];
    const vistas = new Set<string>();
    for (const p of this.impresiones) {
      const ilu = p.illustration_id ?? p.card_faces?.[0]?.illustration_id ?? p.id;
      if (!vistas.has(ilu)) { vistas.add(ilu); artes.push(p); }
    }
    if (artes.length < 2) { this.aviso.mostrar('Esta carta solo tiene una ilustración'); return; }
    const ops = this.huecos.map((h, i) => ({ h, p: artes[i % artes.length] }))
      .filter(x => x.h.linea.carta.id !== x.p.id)
      .map(x => this.copias.editar(x.h.linea.copia.id, { impresion: x.p.id, separar: 1 } as any));
    this.ejecutar(ops, artes.length >= this.huecos.length ? 'Cada copia con su propia ilustración' : `${artes.length} ilustraciones repartidas`);
  }

  /** Una copia más, con este arte. */
  otraConEsteArte(impresion: any): void {
    const f = this.artesFila; if (!f || this.aplicando) { return; }
    this.aplicando = true;
    this.copias.anadir(this.id, impresion, { zona: f.zona, acabado: f.lineas[0].copia.acabado }).subscribe({
      next: () => { this.hueco = this.huecos.length; this.aviso.mostrar(`Otra ${f.nombre}, con el arte de ${impresion.set_name}`, 1600); this.refrescarArtes(); },
      error: () => { this.aplicando = false; }
    });
  }

  esActual(p: any): boolean { return this.huecos[this.hueco]?.linea.carta.id === p.id; }
  usada(p: any): number { return this.huecos.filter(h => h.linea.carta.id === p.id).length; }
  imagenPeq(c: any): string { return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal ?? ''; }

  porNombre = (_: number, f: Fila) => f.nombre;
  porGrupo = (_: number, g: { grupo: string }) => g.grupo;
  porZona = (_: number, v: { zona: { valor: string } }) => v.zona.valor;
  porCmc = (_: number, c: { cmc: string }) => c.cmc;
}
