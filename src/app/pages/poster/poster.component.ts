import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';

type Esquina = 'ai' | 'ad' | 'bi' | 'bd' | 'no';
type Papel = 'a4' | 'a3' | 'letter';

const PAPELES: Record<Papel, { nombre: string; w: number; h: number }> = {
  a4: { nombre: 'A4', w: 210, h: 297 },
  a3: { nombre: 'A3', w: 297, h: 420 },
  letter: { nombre: 'Carta', w: 215.9, h: 279.4 }
};

/**
 * Póster de una carta: la ilustración (o la carta entera) a la mayor resolución que da Scryfall,
 * con el nombre, la edición y el coste de maná donde se elija. La vista previa y el PDF salen del
 * mismo lienzo, así que lo que se ve es lo que se imprime.
 */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  selector: 'app-poster',
  templateUrl: './poster.component.html',
  styleUrls: ['./poster.component.css'],
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class PosterComponent implements OnInit, OnDestroy {
  @ViewChild('lienzo') lienzo!: ElementRef<HTMLCanvasElement>;

  carta: any = null;
  fallo = false;
  cara = 0;

  contenido: 'arte' | 'carta' = 'arte';
  papel: Papel = 'a4';
  orientacion: 'auto' | 'vertical' | 'horizontal' = 'auto';
  encaje: 'llenar' | 'margen' = 'llenar';
  posNombre: Esquina = 'bi';
  posEdicion: Esquina = 'bd';
  posColores: Esquina = 'ai';
  textoClaro = true;

  readonly papeles = Object.entries(PAPELES).map(([clave, p]) => ({ clave: clave as Papel, nombre: p.nombre }));
  readonly esquinas: { clave: Esquina; nombre: string }[] = [
    { clave: 'ai', nombre: 'Arriba a la izquierda' }, { clave: 'ad', nombre: 'Arriba a la derecha' },
    { clave: 'bi', nombre: 'Abajo a la izquierda' }, { clave: 'bd', nombre: 'Abajo a la derecha' },
    { clave: 'no', nombre: 'No ponerlo' }
  ];

  generando = false;
  resolucion = '';
  /** Puntos por pulgada que dará la imagen en el papel elegido: por debajo de ~100 se verá blanda. */
  ppp = 0;
  private imagenes = new Map<string, Promise<HTMLImageElement>>();
  private edicion: { nombre: string; icono: string } | null = null;
  private pintando = 0;

  constructor(private ruta: ActivatedRoute, private scryfall: ScryfallService, private http: HttpClient,
              private tinte: TinteService, private aviso: AvisoService) {}

  ngOnInit(): void {
    this.ruta.paramMap.subscribe(p => {
      const id = p.get('sid');
      if (!id) { this.fallo = true; return; }
      this.scryfall.getCard(id).subscribe({
        next: c => {
          this.carta = c;
          this.tinte.set(this.tinte.deCarta(c));
          this.http.get<any>(`https://api.scryfall.com/sets/${c.set}`).subscribe({
            next: s => { this.edicion = { nombre: s.name, icono: s.icon_svg_uri }; this.pintar(); },
            error: () => { this.edicion = { nombre: c.set_name, icono: '' }; this.pintar(); }
          });
          setTimeout(() => this.pintar());
        },
        error: () => this.fallo = true
      });
    });
  }

  ngOnDestroy(): void { this.pintando++; }

  get dobleCara(): boolean { return !this.carta?.image_uris && this.carta?.card_faces?.length > 1; }
  private get caraActual(): any { return this.dobleCara ? this.carta.card_faces[this.cara] : this.carta; }
  private get uris(): any { return this.dobleCara ? this.carta.card_faces[this.cara].image_uris : (this.carta.image_uris ?? this.carta.card_faces?.[0]?.image_uris); }
  get nombre(): string { return this.caraActual?.printed_name ?? this.caraActual?.name ?? ''; }

  /** La mejor imagen que hay: PNG (745×1040) para la carta entera, y la ilustración recortada para el arte. */
  get fuente(): string { return this.contenido === 'arte' ? this.uris?.art_crop : this.uris?.png; }

  get hoja(): { w: number; h: number } {
    const p = PAPELES[this.papel];
    const horizontal = this.orientacion === 'horizontal' || (this.orientacion === 'auto' && this.contenido === 'arte');
    return horizontal ? { w: p.h, h: p.w } : { w: p.w, h: p.h };
  }

  cambiar(): void { this.pintar(); }

  /** La carta entera ya lleva su nombre y su coste: encima, por defecto, nada; la ilustración sí los lleva. */
  cambiarContenido(): void {
    if (this.contenido === 'carta') { this.posNombre = 'no'; this.posEdicion = 'no'; this.posColores = 'no'; }
    else { this.posNombre = 'bi'; this.posEdicion = 'bd'; this.posColores = 'ai'; }
    this.pintar();
  }

  girarCara(): void { this.cara = this.cara ? 0 : 1; this.pintar(); }

  private cargar(url: string): Promise<HTMLImageElement> {
    if (!this.imagenes.has(url)) {
      this.imagenes.set(url, fetch(url).then(r => { if (!r.ok) { throw new Error(String(r.status)); } return r.blob(); })
        .then(b => new Promise<HTMLImageElement>((ok, mal) => {
          const img = new Image(); img.onload = () => ok(img); img.onerror = mal; img.src = URL.createObjectURL(b);
        })));
    }
    return this.imagenes.get(url)!;
  }

  /** Vista previa: el mismo dibujo, a menos resolución. */
  async pintar(): Promise<void> {
    const c = this.lienzo?.nativeElement;
    if (!c || !this.carta) { return; }
    const turno = ++this.pintando;
    const { w, h } = this.hoja;
    const escala = 900 / Math.max(w, h);
    const lienzo = await this.dibujar(escala);
    if (turno !== this.pintando || !lienzo) { return; }
    c.width = lienzo.width; c.height = lienzo.height;
    c.getContext('2d')!.drawImage(lienzo, 0, 0);
  }

  /** Dibuja el póster entero a `escala` píxeles por milímetro. */
  private async dibujar(escala: number): Promise<HTMLCanvasElement | null> {
    const { w, h } = this.hoja;
    const W = Math.round(w * escala), H = Math.round(h * escala);
    const lienzo = document.createElement('canvas');
    lienzo.width = W; lienzo.height = H;
    const ctx = lienzo.getContext('2d')!;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#0d0b18'; ctx.fillRect(0, 0, W, H);

    let img: HTMLImageElement;
    try { img = await this.cargar(this.fuente); } catch { this.aviso.mostrar('No se ha podido cargar la imagen de Scryfall.'); return null; }
    this.resolucion = `${img.naturalWidth} × ${img.naturalHeight} px`;
    this.ppp = Math.round(Math.max(img.naturalWidth, img.naturalHeight) / (Math.max(this.hoja.w, this.hoja.h) / 25.4));

    // Encaje: llenar recorta los bordes; con margen se ve entera sobre un paspartú oscuro
    const margen = this.encaje === 'margen' ? Math.min(W, H) * 0.07 : 0;
    const aw = W - 2 * margen, ah = H - 2 * margen;
    const r = this.encaje === 'llenar' ? Math.max(aw / img.naturalWidth, ah / img.naturalHeight) : Math.min(aw / img.naturalWidth, ah / img.naturalHeight);
    const dw = img.naturalWidth * r, dh = img.naturalHeight * r;
    if (this.encaje === 'llenar') {
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      // Fondo: la misma imagen muy desenfocada, para que el paspartú tome sus colores
      ctx.save(); ctx.filter = `blur(${Math.round(Math.min(W, H) * 0.04)}px) brightness(.45)`;
      const rf = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      ctx.drawImage(img, (W - img.naturalWidth * rf) / 2, (H - img.naturalHeight * rf) / 2, img.naturalWidth * rf, img.naturalHeight * rf);
      ctx.restore();
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = margen * 0.5; ctx.shadowOffsetY = margen * 0.12;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh); ctx.restore();
    }

    // Lo que va encima, agrupado por esquina (si dos van en la misma, se apilan)
    const piezas: { pos: Esquina; tipo: 'nombre' | 'edicion' | 'colores' }[] = [];
    if (this.posColores !== 'no') { piezas.push({ pos: this.posColores, tipo: 'colores' }); }
    if (this.posNombre !== 'no') { piezas.push({ pos: this.posNombre, tipo: 'nombre' }); }
    if (this.posEdicion !== 'no') { piezas.push({ pos: this.posEdicion, tipo: 'edicion' }); }
    const u = Math.min(W, H) / 100; // unidad: 1 % del lado corto
    const borde = margen + u * 5;
    const claro = this.textoClaro ? '#f4eee0' : '#14101f';
    await document.fonts.ready;

    for (const esquina of ['ai', 'ad', 'bi', 'bd'] as Esquina[]) {
      const aqui = piezas.filter(p => p.pos === esquina);
      if (!aqui.length) { continue; }
      const arriba = esquina[0] === 'a', izquierda = esquina[1] === 'i';
      // Velo suave en esa esquina para que el texto se lea sobre cualquier ilustración
      const g = ctx.createRadialGradient(izquierda ? 0 : W, arriba ? 0 : H, 0, izquierda ? 0 : W, arriba ? 0 : H, Math.max(W, H) * 0.55);
      const velo = this.textoClaro ? '10,8,20' : '244,238,224';
      g.addColorStop(0, `rgba(${velo},.62)`); g.addColorStop(1, `rgba(${velo},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      const ordenadas = arriba ? aqui : [...aqui].reverse();
      let y = arriba ? borde : H - borde;
      for (const p of ordenadas) {
        const alto = await this.pieza(ctx, p.tipo, izquierda ? borde : W - borde, y, izquierda, arriba, u, claro);
        y += (arriba ? 1 : -1) * (alto + u * 1.6);
      }
    }
    return lienzo;
  }

  /** Dibuja una pieza anclada en (x, y) y devuelve su alto. */
  private async pieza(ctx: CanvasRenderingContext2D, tipo: 'nombre' | 'edicion' | 'colores', x: number, y: number,
                      izquierda: boolean, arriba: boolean, u: number, color: string): Promise<number> {
    ctx.fillStyle = color;
    ctx.textAlign = izquierda ? 'left' : 'right';
    ctx.textBaseline = arriba ? 'top' : 'bottom';
    if (tipo === 'nombre') {
      let t = u * 7.5;
      ctx.font = `${t}px Gloock, 'Times New Roman', serif`;
      const max = ctx.canvas.width * 0.8;
      while (ctx.measureText(this.nombre).width > max && t > u * 3) { t *= 0.92; ctx.font = `${t}px Gloock, 'Times New Roman', serif`; }
      ctx.fillText(this.nombre, x, y);
      return t;
    }
    if (tipo === 'edicion') {
      const t = u * 2.6, lado = u * 3.6;
      ctx.font = `italic ${t}px Spectral, Georgia, serif`;
      const texto = `${this.edicion?.nombre ?? this.carta.set_name} · ${(this.carta.released_at ?? '').slice(0, 4)}`;
      const ancho = ctx.measureText(texto).width;
      const yTexto = arriba ? y + (lado - t) / 2 : y - (lado - t) / 2;
      let icono: HTMLCanvasElement | null = null;
      if (this.edicion?.icono) { icono = await this.tenido(this.edicion.icono, lado, color).catch(() => null); }
      if (icono) {
        const ix = izquierda ? x : x - lado;
        ctx.drawImage(icono, ix, arriba ? y : y - lado, lado, lado);
        ctx.fillText(texto, izquierda ? x + lado + u : x - lado - u, yTexto);
      } else {
        ctx.fillText(texto, x, y);
      }
      void ancho;
      return lado;
    }
    // Coste de maná con los símbolos oficiales
    const coste: string = this.caraActual?.mana_cost || this.carta.mana_cost || '';
    const simbolos = [...coste.matchAll(/\{([^}]+)\}/g)].map(m => m[1].replace('/', ''));
    const colores = simbolos.length ? simbolos : (this.carta.color_identity?.length ? this.carta.color_identity : ['C']);
    const lado = u * 5, sep = u * 0.9;
    const total = colores.length * lado + (colores.length - 1) * sep;
    let cx = izquierda ? x : x - total;
    for (const s of colores) {
      try {
        const img = await this.cargar(`https://svgs.scryfall.io/card-symbols/${encodeURIComponent(s)}.svg`);
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = u; ctx.shadowOffsetY = u * 0.25;
        ctx.drawImage(img, cx, arriba ? y : y - lado, lado, lado); ctx.restore();
      } catch { /* sin símbolo, se salta */ }
      cx += lado + sep;
    }
    return lado;
  }

  /** Un SVG de un solo color (el símbolo de la edición), pintado del color del texto. */
  private async tenido(url: string, lado: number, color: string): Promise<HTMLCanvasElement> {
    const img = await this.cargar(url);
    const c = document.createElement('canvas');
    const px = Math.max(8, Math.round(lado * 2));
    c.width = px; c.height = px;
    const ctx = c.getContext('2d')!;
    const r = Math.min(px / (img.naturalWidth || px), px / (img.naturalHeight || px));
    const w = (img.naturalWidth || px) * r, h = (img.naturalHeight || px) * r;
    ctx.drawImage(img, (px - w) / 2, (px - h) / 2, w, h);
    ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = color; ctx.fillRect(0, 0, px, px);
    return c;
  }

  /** PDF a tamaño de hoja real, dibujado a 200 píxeles por pulgada. */
  async descargarPdf(): Promise<void> {
    if (!this.carta || this.generando) { return; }
    this.generando = true;
    try {
      const lienzo = await this.dibujar(200 / 25.4);
      if (!lienzo) { return; }
      const { jsPDF } = await import('jspdf');
      const { w, h } = this.hoja;
      const pdf = new jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
      pdf.addImage(lienzo.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, w, h, undefined, 'SLOW');
      pdf.setProperties({ title: `Póster · ${this.nombre}` });
      pdf.save(`poster-${this.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
    } finally {
      this.generando = false;
    }
  }

  /** La imagen original de Scryfall tal cual, a su resolución máxima. */
  async descargarImagen(): Promise<void> {
    const b = await fetch(this.fuente).then(r => r.blob());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${this.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${this.contenido === 'arte' ? 'ilustracion' : 'carta'}.${this.contenido === 'arte' ? 'jpg' : 'png'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}
