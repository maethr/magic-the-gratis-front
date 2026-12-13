import { Component, OnInit, ChangeDetectionStrategy, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { AlbumInfo, Copia, Zona, precio } from 'src/app/core/models/copia';
import { Formato, formato } from 'src/app/core/models/formatos';
import { Aviso, GRUPOS, LineaMazo, grupoDe, leerLista, validar, puedeSerComandante } from 'src/app/core/models/validador';

interface Fila { nombre: string; carta: any; lineas: LineaMazo[]; cantidad: number; tienes: number; problema: boolean; }

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-mazo',
  templateUrl: './mazo.component.html',
  styleUrls: ['./mazo.component.css']
})
export class MazoComponent implements OnInit {

  @ViewChild('pegar') pegar!: ElementRef<HTMLDialogElement>;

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
    private aviso: AvisoService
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

  cargar(): void {
    this.copias.album(this.id).subscribe(a => {
      if (a.tipo !== 'mazo') { this.router.navigate(['/album', a.id], { replaceUrl: true }); return; }
      this.mazo = a; this.f = formato(a.formato);
      this.copias.copiasDeAlbum(this.id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        this.lineas = ls; this.recalcular(); this.cargando = false;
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
      const f = porNombre.get(n) ?? { nombre: n, carta: l.carta, lineas: [], cantidad: 0, tienes: this.tienes(n), problema: problemas.has(n) };
      f.lineas.push(l); f.cantidad += l.copia.cantidad; porNombre.set(n, f);
    }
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
    const items = leerLista(this.textoLista);
    if (!items.length) { return; }
    this.leyendo = true;
    const ids = items.map(i => i.set && i.numero ? { set: i.set, collector_number: i.numero } : i.set ? { name: i.nombre, set: i.set } : { name: i.nombre });
    this.scryfall.porNombres(ids as any).subscribe({
      next: r => {
        // Scryfall devuelve en orden y quita las que no encuentra: se emparejan por nombre o por edición y número
        const usadas = new Set<any>();
        const copias: Partial<Copia>[] = [];
        this.noEncontradas = [];
        for (const it of items) {
          const c = r.data.find(d => !usadas.has(d) && (it.set && it.numero ? d.set === it.set && d.collector_number === it.numero
            : d.name.toLowerCase() === it.nombre.toLowerCase() || d.name.toLowerCase().startsWith(it.nombre.toLowerCase() + ' //')
              || d.card_faces?.some((f: any) => f.name.toLowerCase() === it.nombre.toLowerCase())));
          if (!c) { this.noEncontradas.push(it.nombre); continue; }
          usadas.add(c);
          copias.push({ scryfallId: c.id, nombre: c.name, oracleId: c.oracle_id ?? c.card_faces?.[0]?.oracle_id, cantidad: it.cantidad, zona: it.zona as Zona, acabado: it.foil ? 'foil' : 'normal' });
        }
        if (!copias.length) { this.leyendo = false; return; }
        this.copias.lote(this.id, copias).subscribe(() => {
          this.leyendo = false;
          const n = copias.reduce((s, c) => s + (c.cantidad ?? 1), 0);
          this.aviso.mostrar(`${n} cartas añadidas al mazo`);
          if (!this.noEncontradas.length) { this.pegar.nativeElement.close(); this.textoLista = ''; }
          this.cargar();
        });
      },
      error: () => { this.leyendo = false; this.aviso.mostrar('Scryfall no responde. Inténtalo en un momento.'); }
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
    const bloque = (z: string) => {
      const m = new Map<string, number>();
      for (const l of this.en(z)) { m.set(l.carta.name, (m.get(l.carta.name) ?? 0) + l.copia.cantidad); }
      return [...m].map(([n, c]) => `${c} ${n}`).join('\n');
    };
    const partes: string[] = [];
    if (this.en('comandante').length) { partes.push('Commander\n' + bloque('comandante')); }
    if (this.en('companero').length) { partes.push('Companion\n' + bloque('companero')); }
    partes.push((partes.length ? 'Deck\n' : '') + bloque('principal'));
    if (this.en('banquillo').length) { partes.push('Sideboard\n' + bloque('banquillo')); }
    navigator.clipboard.writeText(partes.join('\n\n')).then(() => this.aviso.mostrar('Lista copiada. Pégala en Arena, Moxfield o donde quieras.'));
  }

  porNombre = (_: number, f: Fila) => f.nombre;
  porGrupo = (_: number, g: { grupo: string }) => g.grupo;
  porZona = (_: number, v: { zona: { valor: string } }) => v.zona.valor;
  porCmc = (_: number, c: { cmc: string }) => c.cmc;
}
