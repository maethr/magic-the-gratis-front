import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { esBasica } from 'src/app/core/models/validador';

interface Pieza { src: string; nombre: string; zona: string; basica: boolean; trasera: boolean; }

/**
 * Hojas para imprimir cartas a tamaño real (63 × 88 mm), nueve por hoja.
 * El tamaño sale exacto si se imprime al 100 %, sin «ajustar a la página».
 */
@Component({
  standalone: false,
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
  basicas = true;
  traseras = true;
  separacion = 0.2;
  marcas = true;
  papel: 'A4' | 'letter' = 'A4';
  calidad: 'large' | 'png' = 'large';
  readonly separaciones = [{ v: 0, es: 'Juntas' }, { v: 0.2, es: '0,2 mm' }, { v: 1, es: '1 mm' }, { v: 3, es: '3 mm' }];

  hojas: Pieza[][] = [];
  preparando = false;
  total = 0;

  constructor(private preferencias: PreferenciasService, private ruta: ActivatedRoute, private copias: CopiasService, private scryfall: ScryfallService) { }

  ngOnInit(): void {
    this.papel = this.preferencias.valor.papel;
    const prefs = JSON.parse(localStorage.getItem('magic.imprimir') ?? '{}');
    Object.assign(this, { ...['separacion', 'marcas', 'papel', 'calidad', 'traseras'].reduce((o, k) => (k in prefs ? { ...o, [k]: prefs[k] } : o), {}) });

    const sid = this.ruta.snapshot.paramMap.get('sid');
    if (sid) {
      this.unaCarta = true;
      this.scryfall.getCard(sid).subscribe(c => {
        this.cartaSuelta = c; this.titulo = c.printed_name || c.name; this.volver = ['/carta', c.id];
        this.cargando = false; this.componer();
      });
      return;
    }
    const id = +this.ruta.snapshot.paramMap.get('id')!;
    this.copias.album(id).subscribe(a => {
      this.titulo = a.nombre; this.volver = [a.tipo === 'mazo' ? '/mazo' : '/album', a.id];
      this.copias.copiasDeAlbum(id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        const orden = ['comandante', 'companero', 'principal', 'banquillo'];
        this.todas = ls.sort((x, y) => orden.indexOf(x.copia.zona ?? 'principal') - orden.indexOf(y.copia.zona ?? 'principal'))
          .flatMap(l => Array.from({ length: l.copia.cantidad }, () => this.piezas(l.carta, l.copia.zona ?? 'principal')).flat());
        this.banquillo = false;
        this.cargando = false; this.componer();
      }));
    });
  }

  /** Una o dos piezas por carta: la cara y, si es de doble cara, el reverso. */
  private piezas(c: any, zona: string): Pieza[] {
    const img = (u: any) => u?.[this.calidad] ?? u?.large ?? u?.normal ?? '';
    const basica = esBasica(c);
    if (c.image_uris) { return [{ src: img(c.image_uris), nombre: c.name, zona, basica, trasera: false }]; }
    return (c.card_faces ?? []).map((f: any, i: number) => ({ src: img(f.image_uris), nombre: f.name, zona, basica, trasera: i > 0 }));
  }

  componer(): void {
    localStorage.setItem('magic.imprimir', JSON.stringify({ separacion: this.separacion, marcas: this.marcas, papel: this.papel, calidad: this.calidad, traseras: this.traseras }));
    let lista: Pieza[];
    if (this.unaCarta) {
      lista = this.cartaSuelta ? Array.from({ length: this.copiasDeUna }, () => this.piezas(this.cartaSuelta, 'principal')).flat() : [];
    } else {
      lista = this.todas;
    }
    lista = lista.filter(p => (this.banquillo || p.zona !== 'banquillo') && (this.basicas || !p.basica) && (this.traseras || !p.trasera));
    this.total = lista.length;
    this.hojas = [];
    for (let i = 0; i < lista.length; i += 9) { this.hojas.push(lista.slice(i, i + 9)); }
  }

  /** Recalcula las imágenes cuando cambia la calidad. */
  cambiarCalidad(): void {
    if (!this.unaCarta) {
      const id = +this.ruta.snapshot.paramMap.get('id')!;
      this.cargando = true;
      this.copias.copiasDeAlbum(id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        const orden = ['comandante', 'companero', 'principal', 'banquillo'];
        this.todas = ls.sort((x, y) => orden.indexOf(x.copia.zona ?? 'principal') - orden.indexOf(y.copia.zona ?? 'principal'))
          .flatMap(l => Array.from({ length: l.copia.cantidad }, () => this.piezas(l.carta, l.copia.zona ?? 'principal')).flat());
        this.cargando = false; this.componer();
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
  }

  /** Posiciones en mm de los bordes de cada columna o fila, con la separación elegida. */
  cortes(n: number, tam = 63): number[] {
    const out: number[] = [];
    for (let k = 0; k < n; k++) { const ini = k * (tam + this.separacion); out.push(ini, ini + tam); }
    return [...new Set(out.map(v => +v.toFixed(2)))];
  }
  filas(h: Pieza[]): number { return Math.ceil(h.length / 3); }

  porIndice = (i: number) => i;
}
