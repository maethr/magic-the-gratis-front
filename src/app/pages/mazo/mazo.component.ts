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
    private listas: ListasService
  ) { }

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
        this.lineas = ls; this.recalcular(); this.cargando = false; despues?.();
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
    this.avisos = validar(this.lineas, this.f);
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
    this.copias.editar(l.copia.id, { cantidad: Math.max(0, nueva) }).subscribe({ error: () => { this.aviso.mostrar('No se ha podido guardar.'); this.cargar(); } });
  }

  mover(f: Fila, zona: Zona): void {
    for (const l of f.lineas) {
      l.copia.zona = zona;
      this.copias.editar(l.copia.id, { zona }).subscribe();
    }
    this.recalcular();
    this.aviso.mostrar(`${f.nombre} en ${this.zonas.find(z => z.valor === zona)?.nombre.toLowerCase()}`);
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
      const zona: Zona = this.f.comandante && !this.en('comandante').length && puedeSerComandante(carta) && this.zonaNueva === 'principal' && !this.lineas.length ? 'comandante' : this.zonaNueva;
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

  copiarLista(): void {
    // Una línea por impresión: así se conservan las ilustraciones al pegarla en Moxfield, Archidekt o aquí
    const bloque = (z: string) => this.en(z)
      .map(l => `${l.copia.cantidad} ${l.carta.name} (${(l.carta.set ?? '').toUpperCase()}) ${l.carta.collector_number}${l.copia.acabado === 'foil' ? ' *F*' : ''}`)
      .join('\n');
    const partes: string[] = [];
    if (this.en('comandante').length) { partes.push('Commander\n' + bloque('comandante')); }
    if (this.en('companero').length) { partes.push('Companion\n' + bloque('companero')); }
    partes.push((partes.length ? 'Deck\n' : '') + bloque('principal'));
    if (this.en('banquillo').length) { partes.push('Sideboard\n' + bloque('banquillo')); }
    navigator.clipboard.writeText(partes.join('\n\n')).then(() => this.aviso.mostrar('Lista copiada. Pégala en Arena, Moxfield o donde quieras.'));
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
