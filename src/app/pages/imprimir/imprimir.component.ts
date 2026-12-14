import { ColaService } from '../../core/services/local/cola.service';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ArchidektService } from 'src/app/core/services/data/archidekt.service';
import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { esBasica } from 'src/app/core/models/validador';
import { AvisoService } from 'src/app/core/services/local/aviso.service';

interface Pieza { src: string; nombre: string; zona: string; basica: boolean; trasera: boolean; dorso: string; ficha?: boolean; oracle?: string; cara?: number; }

/** Dorso estándar de Magic que publica Scryfall. */
const DORSO = 'https://backs.scryfall.io/large/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg';

/**
 * Hojas para imprimir cartas a tamaño real (63 × 88 mm), nueve por hoja.
 * El tamaño sale exacto si se imprime al 100 %, sin «ajustar a la página».
 */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-imprimir',
  templateUrl: './imprimir.component.html',
  styleUrls: ['./imprimir.component.css']
})
export class ImprimirComponent implements OnInit {

  titulo = '';
  volver: any[] = ['/coleccion'];
  cargando = true;
  private todas: Pieza[] = [];
  /** Para una carta suelta: cuántas copias. */
  unaCarta = false;
  copiasDeUna = 4;
  private cartaSuelta: any = null;

  // Opciones
  banquillo = false;
  /** Las básicas casi todo el mundo las tiene: fuera por defecto (30 Montañas son 4 hojas) */
  basicas = false;
  traseras = true;
  separacion = 0.2;
  marcas = true;
  papel: 'A4' | 'letter' = 'A4';
  calidad: 'large' | 'png' = 'large';
  /** Borde negro extra alrededor de cada carta: si el corte se desvía, no queda filo blanco. */
  sangrado = 0;
  readonly sangrados = [{ v: 0, es: 'Sin borde' }, { v: 1, es: '1 mm' }, { v: 2, es: '2 mm' }];
  /** Tras cada hoja, otra con los dorsos colocados en espejo para imprimir a doble cara. */
  dorsos = false;
  /** Añade las fichas (tokens) que crean las cartas del mazo. */
  fichas = false;
  private piezasFichas: Pieza[] = [];
  private idsFichas = new Set<string>();
  generandoPdf = 0;

  readonly separaciones = [{ v: 0, es: 'Juntas' }, { v: 0.2, es: '0,2 mm' }, { v: 1, es: '1 mm' }, { v: 3, es: '3 mm' }];

  /** Arte elegido en la vista previa, por carta (oracle): solo para esta impresión. */
  private artes = new Map<string, any>();
  @ViewChild('arteDlg') arteDlg?: ElementRef<HTMLDialogElement>;
  arteDe: Pieza | null = null;
  impresiones: any[] = [];
  buscandoArtes = false;
  /** La primera vez que aparecen las hojas, las cartas se van posando una a una. */
  montando = false;
  private montada = false;
  /** Cartas ocultas hasta que las imágenes de la primera hoja están listas. */
  esperando = false;

  /** Espera a la primera hoja (como mucho 5 s) y entonces las cartas se posan una a una. */
  private async posar(): Promise<void> {
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.hoja:first-child .hoja__carta img'));
    await Promise.race([Promise.all(imgs.map(i => i.decode().catch(() => null))), new Promise(r => setTimeout(r, 5000))]);
    this.esperando = false; this.montando = true; this.cd.detectChanges();
    setTimeout(() => { this.montando = false; this.cd.detectChanges(); }, 1500 + imgs.length * 70);
  }

  /** Abre el selector de arte de una carta de la hoja. */
  elegirArte(p: Pieza): void {
    if (!p.oracle) { return; }
    this.arteDe = p; this.impresiones = []; this.buscandoArtes = true;
    this.arteDlg?.nativeElement.showModal();
    // Primero las impresas en español (si las prefieres), luego cada ilustración en inglés
    const vacio = of({ data: [] });
    forkJoin([
      this.espanol ? this.scryfall.search(`oracleid:${p.oracle} lang:es game:paper`, { unique: 'prints', page: 1 } as any).pipe(catchError(() => vacio)) : vacio,
      this.scryfall.search(`oracleid:${p.oracle} game:paper`, { unique: 'art', page: 1 } as any).pipe(catchError(() => vacio))
    ]).subscribe(([es, en]: any[]) => {
      this.impresiones = [...es.data, ...en.data].filter((c: any) => (c.image_uris || c.card_faces?.[0]?.image_uris) && c.image_status !== 'placeholder' && c.image_status !== 'missing').slice(0, 60);
      this.buscandoArtes = false; this.cd.detectChanges();
    });
  }

  miniatura(c: any): string { return c.image_uris?.normal ?? c.card_faces?.[0]?.image_uris?.normal ?? ''; }

  usarArte(c: any): void {
    if (!this.arteDe?.oracle) { return; }
    this.artes.set(this.arteDe.oracle, c);
    this.arteDlg?.nativeElement.close();
    this.componer();
    this.aviso.mostrar(`Arte cambiado: todas las copias de ${this.arteDe.nombre}${c.lang === 'es' ? ', en español' : this.espanol ? ', en inglés' : ''}`);
  }

  /** Cambia la pieza por la del arte elegido, si lo hay. */
  private conArte(p: Pieza): Pieza {
    const c = p.oracle ? this.artes.get(p.oracle) : null;
    if (!c) { return p; }
    const nueva = this.piezas(c, p.zona)[p.cara ?? 0];
    return nueva ? { ...p, src: nueva.src, dorso: nueva.dorso, nombre: nueva.nombre } : p;
  }

  /** Cartas que se salen de la identidad de color del comandante (no valen en Commander). */
  readonly nueve = Array.from({ length: 9 }, (_, i) => i);

  /** Mira la identidad de color: el comandante marca los colores que puede llevar el mazo. */
  private revisarIdentidad(cartas: { carta: any; zona: string }[]): void {
    const mando = cartas.filter(x => x.zona === 'comandante' || x.zona === 'companero');
    if (!mando.length) { this.cartasFuera = []; return; }
    const colores = new Set(mando.flatMap(x => x.carta?.color_identity ?? []));
    const fuera = new Map<string, any>();
    cartas.filter(x => x.zona === 'principal' && (x.carta?.color_identity ?? []).some((c: string) => !colores.has(c)))
      .forEach(x => fuera.set(x.carta.oracle_id ?? x.carta.name, x.carta));
    this.cartasFuera = [...fuera.values()];
  }
  private cartasFuera: any[] = [];
  /** Nombres de las que se salen, en español si lo prefieres y existe. */
  get fueraDeIdentidad(): string[] {
    return this.cartasFuera.map(c => (this.espanol && this.versionesEs.get(c.oracle_id)?.printed_name) || c.name);
  }

  /** Si se imprime un mazo popular: su id y si solo lo que falta. */
  private popular: { aid: string; faltan: boolean } | null = null;
  hojas: Pieza[][] = [];
  /** Para cada hoja, si es de dorsos (se pinta en espejo). */
  esDorso: boolean[] = [];
  preparando = false;
  total = 0;

  constructor(private aviso: AvisoService, private preferencias: PreferenciasService, private ruta: ActivatedRoute, private copias: CopiasService, private scryfall: ScryfallService, private archidekt: ArchidektService, private cd: ChangeDetectorRef, private cola: ColaService) { }

  ngOnInit(): void {
    this.papel = this.preferencias.valor.papel;
    this.espanol = this.preferencias.valor.espanol;
    const prefs = JSON.parse(localStorage.getItem('magic.imprimir') ?? '{}');
    Object.assign(this, { ...['separacion', 'marcas', 'papel', 'calidad', 'traseras', 'sangrado', 'dorsos'].reduce((o, k) => (k in prefs ? { ...o, [k]: prefs[k] } : o), {}) });

    if (this.ruta.snapshot.data['cola']) { this.cargarCola(); return; }
    const sid = this.ruta.snapshot.paramMap.get('sid');
    if (sid) {
      this.unaCarta = true;
      this.scryfall.getCard(sid).subscribe(c => {
        this.cartaSuelta = c; this.titulo = c.printed_name || c.name; this.volver = ['/carta', c.id];
        this.cargando = false; this.listo();
      });
      return;
    }
    const aid = this.ruta.snapshot.paramMap.get('aid');
    if (aid) { this.cargarPopular(aid, this.ruta.snapshot.queryParamMap.get('faltan') === '1'); return; }
    const id = +this.ruta.snapshot.paramMap.get('id')!;
    this.copias.album(id).subscribe(a => {
      this.titulo = a.nombre; this.volver = [a.tipo === 'mazo' ? '/mazo' : '/album', a.id];
      this.copias.copiasDeAlbum(id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        const orden = ['comandante', 'companero', 'principal', 'banquillo'];
        this.todas = ls.sort((x, y) => orden.indexOf(x.copia.zona ?? 'principal') - orden.indexOf(y.copia.zona ?? 'principal'))
          .flatMap(l => Array.from({ length: l.copia.cantidad }, () => this.piezas(l.carta, l.copia.zona ?? 'principal')).flat());
        this.idsFichas = new Set(ls.flatMap(l => (l.carta.all_parts ?? []).filter((x: any) => x.component === 'token').map((x: any) => x.id)));
        this.fichas = this.idsFichas.size > 0;
        if (a.tipo === 'mazo') { this.revisarIdentidad(ls.map(l => ({ carta: l.carta, zona: l.copia.zona ?? 'principal' }))); }
        this.banquillo = false;
        this.cargando = false; this.listo();
      }));
    });
  }

  /** Si se imprime la cola de impresión (cartas sueltas apartadas desde cualquier sitio). */
  deCola = false;

  private cargarCola(): void {
    this.deCola = true; this.titulo = 'Tu cola de impresión'; this.volver = ['/imprimir'];
    const lista = this.cola.lista;
    if (!lista.length) { this.todas = []; this.cargando = false; this.componer(); return; }
    this.scryfall.porNombres(lista.map(c => ({ id: c.id })) as any).subscribe({
      next: r => {
        const porId = new Map(r.data.map((c: any) => [c.id, c]));
        this.todas = lista.filter(c => porId.has(c.id)).flatMap(c => Array.from({ length: c.n }, () => this.piezas(porId.get(c.id), 'principal')).flat());
        this.idsFichas = new Set(r.data.flatMap((c: any) => (c.all_parts ?? []).filter((x: any) => x.component === 'token').map((x: any) => x.id)));
        this.fichas = false;
        this.cargando = false; this.listo();
      },
      error: () => { this.cargando = false; this.aviso.mostrar('No se han podido cargar las cartas de la cola.'); }
    });
  }

  /** Un mazo popular de Archidekt; con «faltan», solo las copias que no tienes en tus álbumes. */
  private cargarPopular(aid: string, faltan: boolean): void {
    this.popular = { aid, faltan };
    forkJoin([this.archidekt.mazo(aid), faltan ? this.copias.todas() : of([]), faltan ? this.copias.albumes() : of([])]).subscribe({
      next: ([m, , albumes]) => {
        this.titulo = faltan ? `${m.nombre}: lo que te falta` : m.nombre;
        this.volver = ['/mazos-populares', m.id];
        const cuantas = m.cartas.map(c => ({ c, n: faltan ? Math.max(0, c.cantidad - this.copias.cuantasDeOracle(c.oracleId, albumes)) : c.cantidad })).filter(x => x.n > 0);
        this.scryfall.porNombres(cuantas.map(x => ({ id: x.c.scryfallId })) as any).subscribe(r => {
          const porId = new Map(r.data.map((c: any) => [c.id, c]));
          const orden = ['comandante', 'principal', 'banquillo'];
          this.todas = cuantas.filter(x => porId.has(x.c.scryfallId))
            .sort((a, b) => orden.indexOf(a.c.zona) - orden.indexOf(b.c.zona))
            .flatMap(x => Array.from({ length: x.n }, () => this.piezas(porId.get(x.c.scryfallId), x.c.zona)).flat());
          this.idsFichas = new Set(r.data.flatMap((c: any) => (c.all_parts ?? []).filter((x: any) => x.component === 'token').map((x: any) => x.id)));
          this.fichas = this.idsFichas.size > 0;
          if (!faltan) { this.revisarIdentidad(cuantas.filter(x => porId.has(x.c.scryfallId)).map(x => ({ carta: porId.get(x.c.scryfallId), zona: x.c.zona }))); }
          this.banquillo = false;
          this.cargando = false; this.listo();
        });
      },
      error: () => { this.cargando = false; this.aviso.mostrar('No se ha podido cargar el mazo de Archidekt.'); }
    });
  }

  /**
   * Una o dos piezas por carta: la cara y, si es de doble cara, el reverso.
   * Cada pieza sabe su dorso: la otra cara en las de doble cara, el dorso de Magic en el resto.
   */
  private piezas(c: any, zona: string): Pieza[] {
    const img = (u: any) => u?.[this.calidad] ?? u?.large ?? u?.normal ?? '';
    const basica = esBasica(c);
    if (c.image_uris) { return [{ src: img(c.image_uris), nombre: c.name, zona, basica, trasera: false, dorso: DORSO, oracle: c.oracle_id, cara: 0 }]; }
    const caras = c.card_faces ?? [];
    return caras.map((f: any, i: number) => ({
      src: img(f.image_uris), nombre: f.name, zona, basica, trasera: i > 0, oracle: c.oracle_id, cara: i,
      dorso: i === 0 && caras[1]?.image_uris ? img(caras[1].image_uris) : DORSO
    }));
  }

  /** Imprimir en español las cartas que se imprimieron en español (las demás, en inglés). */
  espanol = false;
  private versionesEs = new Map<string, any>();
  buscandoEs = false;
  enEspanolN = 0;

  /** Primera composición: si prefieres español, busca antes sus versiones. */
  private listo(): void {
    if (this.fichas && !this.piezasFichas.length) { this.cambiarFichas(); }
    if (this.espanol) { this.cambiarEspanol(); } else { this.componer(); }
  }

  cambiarEspanol(): void {
    if (!this.espanol) { this.componer(); return; }
    const oracles = [...this.todas, ...(this.cartaSuelta ? this.piezas(this.cartaSuelta, 'principal') : [])].map(p => p.oracle!).filter(Boolean);
    this.buscandoEs = true;
    this.scryfall.enEspanol(oracles).subscribe(m => { this.versionesEs = m; this.buscandoEs = false; this.componer(); });
  }

  /** La pieza en su versión española, si existe. */
  private enEs(p: Pieza): Pieza {
    const es = p.oracle ? this.versionesEs.get(p.oracle) : null;
    if (!es) { return p; }
    const img = (u: any) => u?.[this.calidad] ?? u?.large ?? u?.normal;
    const src = es.image_uris ? (p.cara ? null : img(es.image_uris)) : img(es.card_faces?.[p.cara ?? 0]?.image_uris);
    if (!src) { return p; }
    const dorso = !es.image_uris && p.cara === 0 && es.card_faces?.[1]?.image_uris ? img(es.card_faces[1].image_uris) : p.dorso;
    return { ...p, src, dorso, nombre: es.printed_name ?? p.nombre };
  }

  /** Pide las fichas a Scryfall la primera vez que se marcan. */
  cambiarFichas(): void {
    if (this.fichas && !this.piezasFichas.length && this.idsFichas.size) {
      this.scryfall.porNombres([...this.idsFichas].map(id => ({ id })) as any).subscribe(r => {
        this.piezasFichas = r.data.flatMap((c: any) => this.piezas(c, 'fichas').map(p => ({ ...p, ficha: true })));
        this.componer();
      });
    }
    this.componer();
  }
  get hayFichas(): boolean { return !this.unaCarta && this.idsFichas.size > 0; }
  get numFichas(): number { return this.idsFichas.size; }

  componer(): void {
    localStorage.setItem('magic.imprimir', JSON.stringify({ separacion: this.separacion, marcas: this.marcas, papel: this.papel, calidad: this.calidad, traseras: this.traseras, sangrado: this.sangrado, dorsos: this.dorsos }));
    let lista: Pieza[];
    if (this.unaCarta) {
      lista = this.cartaSuelta ? Array.from({ length: this.copiasDeUna }, () => this.piezas(this.cartaSuelta, 'principal')).flat() : [];
    } else {
      lista = this.todas;
    }
    if (this.fichas) { lista = [...lista, ...this.piezasFichas]; }
    // Con dorsos, la cara trasera de una carta de doble cara va en el dorso, no como carta aparte
    const sinTraseras = this.dorsos || !this.traseras;
    lista = lista.filter(p => (this.banquillo || p.zona !== 'banquillo') && (this.basicas || !p.basica) && (!sinTraseras || !p.trasera));
    if (this.espanol) {
      lista = lista.map(p => this.enEs(p));
      this.enEspanolN = lista.filter(p => p.oracle && this.versionesEs.has(p.oracle)).length;
    }
    if (this.artes.size) { lista = lista.map(p => this.conArte(p)); }
    this.total = lista.length;
    if (!this.montada && lista.length) {
      this.montada = true;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { this.esperando = true; setTimeout(() => this.posar()); }
    }
    this.hojas = []; this.esDorso = [];
    for (let i = 0; i < lista.length; i += 9) {
      const h = lista.slice(i, i + 9);
      this.hojas.push(h); this.esDorso.push(false);
      if (this.dorsos) { this.hojas.push(this.espejo(h)); this.esDorso.push(true); }
    }
  }

  /**
   * Hoja de dorsos: misma rejilla con cada fila al revés, para que al dar la vuelta
   * al papel por el lado largo cada dorso caiga detrás de su carta.
   */
  private espejo(h: Pieza[]): Pieza[] {
    const out: Pieza[] = [];
    for (let f = 0; f < h.length; f += 3) {
      const fila = h.slice(f, f + 3).map(p => ({ ...p, src: p.dorso }));
      while (fila.length < 3) { fila.push(null as any); }
      out.push(...fila.reverse());
    }
    return out;
  }

  /** Recalcula las imágenes cuando cambia la calidad. */
  cambiarCalidad(): void {
    if (this.deCola) { this.cargando = true; this.cargarCola(); return; }
    if (this.popular) { this.cargando = true; this.cargarPopular(this.popular.aid, this.popular.faltan); return; }
    if (!this.unaCarta) {
      const id = +this.ruta.snapshot.paramMap.get('id')!;
      this.cargando = true;
      this.copias.copiasDeAlbum(id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        const orden = ['comandante', 'companero', 'principal', 'banquillo'];
        this.todas = ls.sort((x, y) => orden.indexOf(x.copia.zona ?? 'principal') - orden.indexOf(y.copia.zona ?? 'principal'))
          .flatMap(l => Array.from({ length: l.copia.cantidad }, () => this.piezas(l.carta, l.copia.zona ?? 'principal')).flat());
        this.cargando = false; this.listo();
      }));
    } else { this.componer(); }
  }

  get hayBanquillo(): boolean { return this.todas.some(p => p.zona === 'banquillo'); }
  get hayBasicas(): boolean { return this.unaCarta ? false : this.todas.some(p => p.basica); }
  get hayTraseras(): boolean { return this.unaCarta ? !!this.cartaSuelta?.card_faces?.[0]?.image_uris : this.todas.some(p => p.trasera); }

  /** Espera a que todas las imágenes estén decodificadas para no imprimir hojas en blanco. */
  async imprimir(): Promise<void> {
    this.preparando = true;
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.hoja__carta img'));
    await Promise.all(imgs.map(i => i.decode().catch(() => null)));
    this.preparando = false;
    // El tamaño de página va en una regla @page propia para que el navegador no reescale
    let estilo = document.getElementById('papel-pagina') as HTMLStyleElement | null;
    if (!estilo) { estilo = document.createElement('style'); estilo.id = 'papel-pagina'; document.head.appendChild(estilo); }
    estilo.textContent = `@page { size: ${this.papel === 'letter' ? 'letter' : 'A4'} portrait; margin: 0; }`;
    window.print();
    if (this.deCola) { this.vaciarCola('Cola vaciada tras imprimir.'); }
  }

  /** La cola es una lista de usar y tirar: tras exportarla se vacía, con opción de deshacer. */
  private vaciarCola(texto: string): void {
    const antes = this.cola.foto();
    this.cola.vaciar();
    this.aviso.mostrar(texto, 8000, { texto: 'Deshacer', hacer: () => this.cola.restaurar(antes) });
  }

  /** Posiciones en mm de los bordes de cada columna o fila, con la separación elegida. */
  cortes(n: number, tam = 63): number[] {
    const out: number[] = [];
    const celda = tam + 2 * this.sangrado + this.separacion;
    for (let k = 0; k < n; k++) { const ini = k * celda + this.sangrado; out.push(ini, ini + tam); }
    return [...new Set(out.map(v => +v.toFixed(2)))];
  }
  filas(h: Pieza[]): number { return Math.ceil(h.length / 3); }

  /**
   * PDF listo para imprimir: cada hoja a su tamaño real en milímetros. Las imágenes se
   * leen de Scryfall (permite leerlas desde otra web), así que no depende del diálogo del navegador.
   */
  async descargarPdf(): Promise<void> {
    if (!this.hojas.length) { return; }
    this.generandoPdf = 1;
    try {
      const { jsPDF } = await import('jspdf');
      const carta = this.papel === 'letter';
      const W = carta ? 215.9 : 210, H = carta ? 279.4 : 297;
      const pdf = new jsPDF({ unit: 'mm', format: carta ? 'letter' : 'a4', orientation: 'portrait', compress: true });
      const cache = new Map<string, Promise<string>>();
      const leer = (u: string) => {
        if (!cache.has(u)) {
          cache.set(u, fetch(u).then(r => r.blob()).then(b => new Promise<string>((ok, mal) => {
            const fr = new FileReader(); fr.onload = () => ok(fr.result as string); fr.onerror = mal; fr.readAsDataURL(b);
          })));
        }
        return cache.get(u)!;
      };
      const s = this.sangrado, sep = this.separacion;
      const cw = 63 + 2 * s, ch = 88 + 2 * s;
      for (let n = 0; n < this.hojas.length; n++) {
        this.generandoPdf = Math.round((n / this.hojas.length) * 100) || 1;
        if (n) { pdf.addPage(); }
        const h = this.hojas[n];
        const filas = Math.ceil(h.length / 3);
        const x0 = (W - (3 * cw + 2 * sep)) / 2, y0 = (H - (filas * ch + (filas - 1) * sep)) / 2;
        for (let i = 0; i < h.length; i++) {
          const p = h[i]; if (!p) { continue; }
          const x = x0 + (i % 3) * (cw + sep), y = y0 + Math.floor(i / 3) * (ch + sep);
          if (s) { pdf.setFillColor(17, 17, 17); pdf.rect(x, y, cw, ch, 'F'); }
          const datos = await leer(p.src);
          pdf.addImage(datos, datos.startsWith('data:image/png') ? 'PNG' : 'JPEG', x + s, y + s, 63, 88, p.src, 'FAST');
        }
        if (this.marcas && !this.esDorso[n]) {
          pdf.setDrawColor(90); pdf.setLineWidth(0.1);
          const xs = this.cortes(3).map(v => x0 + v), ys = this.cortes(filas, 88).map(v => y0 + v);
          const ancho = 3 * cw + 2 * sep, alto = filas * ch + (filas - 1) * sep;
          for (const x of xs) { pdf.line(x, y0 - 6, x, y0 - 1); pdf.line(x, y0 + alto + 1, x, y0 + alto + 6); }
          for (const y of ys) { pdf.line(x0 - 6, y, x0 - 1, y); pdf.line(x0 + ancho + 1, y, x0 + ancho + 6, y); }
        }
      }
      pdf.save(`${(this.titulo || 'proxies').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'proxies'}.pdf`);
      if (this.deCola) { this.vaciarCola('PDF descargado y cola vaciada. Imprímelo al 100 %.'); }
      else { this.aviso.mostrar('PDF descargado. Imprímelo al 100 %, sin ajustar a la página.'); }
    } catch {
      this.aviso.mostrar('No se ha podido crear el PDF. Prueba con «Imprimir» o con calidad «Buena».');
    } finally {
      this.generandoPdf = 0;
    }
  }

  porIndice = (i: number) => i;
}
