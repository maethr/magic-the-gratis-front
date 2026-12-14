import { Component, OnInit, ChangeDetectionStrategy, HostListener } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { AlbumInfo, Copia, precio } from 'src/app/core/models/copia';
import { TinteService } from 'src/app/core/services/local/tinte.service';

type Orden = 'recientes' | 'nombre' | 'precio' | 'color' | 'rareza' | 'edicion';
interface Linea { copia: Copia; carta: any; }

const ORDEN_COLOR = 'WUBRG';
const ORDEN_RAREZA: Record<string, number> = { mythic: 0, rare: 1, uncommon: 2, common: 3, special: 1, bonus: 1 };

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-album',
  templateUrl: './album.component.html',
  styleUrls: ['./album.component.css']
})
export class AlbumComponent implements OnInit {

  album: AlbumInfo | null = null;
  id = 0;
  lineas: Linea[] = [];
  cargando = true;

  vista: 'rejilla' | 'carpeta' | 'tabla' = 'rejilla';
  orden: Orden = 'recientes';
  filtro = '';
  pagina = 0;
  /** En la carpeta: índice de la doble página visible. */
  hoja = 0;
  pasando: 'adelante' | 'atras' | null = null;

  valor = 0;
  sinPrecio = 0;
  copiasTotales = 0;

  readonly porPagina = 24;
  readonly esqueletos = Array.from({ length: 8 });
  readonly ordenes: { valor: Orden; nombre: string }[] = [
    { valor: 'recientes', nombre: 'Recientes' }, { valor: 'nombre', nombre: 'Nombre' }, { valor: 'precio', nombre: 'Precio' },
    { valor: 'color', nombre: 'Color' }, { valor: 'rareza', nombre: 'Rareza' }, { valor: 'edicion', nombre: 'Edición' },
  ];

  constructor(
    private copias: CopiasService,
    private ruta: ActivatedRoute,
    private router: Router,
    public tinte: TinteService
  ) { }

  ngOnInit(): void {
    const v = localStorage.getItem('magic.vista');
    if (v === 'carpeta' || v === 'rejilla' || v === 'tabla') { this.vista = v; }
    const o = localStorage.getItem('magic.orden') as Orden;
    if (this.ordenes.some(x => x.valor === o)) { this.orden = o; }
    this.ruta.paramMap.subscribe(p => {
      const id = +p.get('id')!;
      if (id !== this.id) { this.id = id; this.cargar(); }
    });
  }

  cargar(): void {
    this.cargando = true;
    this.copias.album(this.id).subscribe(a => {
      if (a.tipo === 'mazo') { this.router.navigate(['/mazo', a.id], { replaceUrl: true }); return; }
      this.album = a;
    });
    this.copias.copiasDeAlbum(this.id).subscribe(cs => {
      this.copias.conCartas(cs).subscribe(ls => {
        this.lineas = ls;
        const v = this.copias.valor(ls);
        this.valor = v.total; this.sinPrecio = v.sinPrecio;
        this.copiasTotales = cs.reduce((n, c) => n + c.cantidad, 0);
        this.cargando = false;
      });
    });
  }

  /** Copias filtradas y ordenadas. */
  get visibles(): Linea[] {
    const f = this.filtro.trim().toLowerCase();
    let ls = f ? this.lineas.filter(l => (l.carta.printed_name || '').toLowerCase().includes(f) || l.carta.name.toLowerCase().includes(f)
      || (l.carta.type_line || '').toLowerCase().includes(f) || (l.carta.set_name || '').toLowerCase().includes(f)) : [...this.lineas];
    const nombre = (l: Linea) => l.carta.name as string;
    const comparar: Record<Orden, (a: Linea, b: Linea) => number> = {
      recientes: (a, b) => b.copia.id - a.copia.id,
      nombre: (a, b) => nombre(a).localeCompare(nombre(b)),
      precio: (a, b) => (precio(b.carta, b.copia.acabado) ?? -1) - (precio(a.carta, a.copia.acabado) ?? -1),
      color: (a, b) => this.claveColor(a.carta) - this.claveColor(b.carta) || nombre(a).localeCompare(nombre(b)),
      rareza: (a, b) => (ORDEN_RAREZA[a.carta.rarity] ?? 4) - (ORDEN_RAREZA[b.carta.rarity] ?? 4) || nombre(a).localeCompare(nombre(b)),
      edicion: (a, b) => (b.carta.released_at || '').localeCompare(a.carta.released_at || '') || (+a.carta.collector_number || 0) - (+b.carta.collector_number || 0),
    };
    return ls.sort(comparar[this.orden]);
  }

  private claveColor(c: any): number {
    const cs: string[] = c.colors ?? c.card_faces?.[0]?.colors ?? [];
    if (!cs.length) { return (c.type_line || '').includes('Land') ? 8 : 7; }
    if (cs.length > 1) { return 6; }
    return ORDEN_COLOR.indexOf(cs[0]);
  }

  get paginas(): number { return Math.max(1, Math.ceil(this.visibles.length / this.porPagina)); }
  get deEstaPagina(): Linea[] { return this.visibles.slice(this.pagina * this.porPagina, (this.pagina + 1) * this.porPagina); }

  /** Carpeta: hojas de 9 bolsillos, dos a la vista. */
  get hojas(): (Linea | null)[][] {
    const v = this.visibles;
    const total = Math.max(2, Math.ceil(v.length / 9) + (Math.ceil(v.length / 9) % 2));
    return Array.from({ length: total }, (_, h) => Array.from({ length: 9 }, (_, i) => v[h * 9 + i] ?? null));
  }
  get dobles(): number { return Math.ceil(this.hojas.length / 2); }
  get izquierda(): (Linea | null)[] { return this.hojas[this.hoja * 2] ?? []; }
  get derecha(): (Linea | null)[] { return this.hojas[this.hoja * 2 + 1] ?? []; }

  /**
   * Índice para la carpeta física: cada página de 9 bolsillos como una rejilla con el nombre,
   * la edición, el número y cuántas copias van en cada bolsillo. Dos páginas por hoja A4.
   */
  async imprimirIndice(): Promise<void> {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const hojas = this.hojas.filter(h => h.some(Boolean));
    const nombre = this.album?.nombre ?? 'Álbum';
    const corta = (t: string, max: number) => pdf.getTextWidth(t) <= max ? t : (() => { let x = t; while (x.length > 1 && pdf.getTextWidth(x + '…') > max) { x = x.slice(0, -1); } return x + '…'; })();
    const anchoCelda = 60, altoCelda = 36, x0 = 15, margenArriba = 22;
    hojas.forEach((celdas, h) => {
      const mitad = h % 2;
      if (h && !mitad) { pdf.addPage(); }
      const y0 = margenArriba + mitad * 140;
      pdf.setFont('times', 'bold'); pdf.setFontSize(13); pdf.setTextColor(30);
      pdf.text(`${nombre} · página ${h + 1} de ${hojas.length}`, x0, y0 - 5);
      celdas.forEach((l, i) => {
        const x = x0 + (i % 3) * anchoCelda, y = y0 + Math.floor(i / 3) * altoCelda;
        pdf.setDrawColor(180); pdf.setLineWidth(.2); pdf.rect(x, y, anchoCelda, altoCelda);
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.setTextColor(140);
        pdf.text(String(h * 9 + i + 1), x + 2.5, y + 4.5);
        if (!l) { return; }
        const c = l.carta;
        pdf.setFont('times', 'bold'); pdf.setFontSize(10.5); pdf.setTextColor(20);
        pdf.text(corta(c.printed_name || c.name, anchoCelda - 6), x + 3, y + 12);
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(80);
        pdf.text(corta(`${(c.set ?? '').toUpperCase()} · nº ${c.collector_number ?? ''}`, anchoCelda - 6), x + 3, y + 18);
        pdf.text(corta(c.set_name ?? '', anchoCelda - 6), x + 3, y + 23);
        const extra = [l.copia.cantidad > 1 ? `×${l.copia.cantidad}` : '', l.copia.acabado !== 'normal' ? l.copia.acabado : ''].filter(Boolean).join(' · ');
        if (extra) { pdf.setFont('helvetica', 'bold'); pdf.setTextColor(40); pdf.text(extra, x + 3, y + altoCelda - 4); }
      });
    });
    pdf.save(`${nombre.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'album'} - indice de carpeta.pdf`);
  }

  pasar(sentido: 1 | -1): void {
    const destino = this.hoja + sentido;
    if (destino < 0 || destino >= this.dobles || this.pasando) { return; }
    this.pasando = sentido > 0 ? 'adelante' : 'atras';
    setTimeout(() => { this.hoja = destino; }, 260);
    setTimeout(() => { this.pasando = null; }, 620);
  }

  @HostListener('document:keydown', ['$event'])
  teclas(e: KeyboardEvent): void {
    if (this.vista !== 'carpeta' || (e.target as HTMLElement)?.closest('input, select, textarea')) { return; }
    if (e.key === 'ArrowRight') { this.pasar(1); }
    if (e.key === 'ArrowLeft') { this.pasar(-1); }
  }

  /** Tabla: precio de una línea (por todas sus copias) y orden desde la cabecera. */
  precioDe(l: Linea): number | null { const p = precio(l.carta, l.copia.acabado); return p === null ? null : p * l.copia.cantidad; }
  ordenarPor(o: Orden): void { this.orden = o; this.cambiarOrden(); }
  readonly ACABADOS: Record<string, string> = { normal: 'Normal', nonfoil: 'Normal', foil: 'Foil', etched: 'Grabada' };

  cambiarVista(v: 'rejilla' | 'carpeta' | 'tabla'): void {
    this.vista = v; this.hoja = 0;
    localStorage.setItem('magic.vista', v);
  }

  cambiarOrden(): void {
    localStorage.setItem('magic.orden', this.orden);
    this.pagina = 0; this.hoja = 0;
  }

  filtrar(): void { this.pagina = 0; this.hoja = 0; }

  irPagina(p: number): void {
    this.pagina = Math.min(Math.max(0, p), this.paginas - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  porId = (_: number, l: Linea) => l.copia.id;

  get esDeseos(): boolean { return this.album?.tipo === 'deseos'; }
}
