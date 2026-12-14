import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { AlbumInfo } from 'src/app/core/models/copia';
import { AvisoService } from 'src/app/core/services/local/aviso.service';

const API = 'https://api.scryfall.com';

/**
 * Añadir cartas con la cámara: se encuadra la carta, se lee su nombre (OCR en el propio
 * navegador, nada sale del móvil salvo el nombre leído) y se busca en Scryfall.
 */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-escanear',
  templateUrl: './escanear.component.html',
  styleUrls: ['./escanear.component.css']
})
export class EscanearComponent implements OnInit, OnDestroy {
  @ViewChild('video') video?: ElementRef<HTMLVideoElement>;

  destinos: AlbumInfo[] = [];
  destino: number | null = null;
  camara = false;
  sinCamara = false;
  leyendo = false;
  estado = '';
  encontrada: any = null;
  anadidas: { carta: any; destino: string }[] = [];
  private flujo: MediaStream | null = null;
  private worker: any = null;

  constructor(private http: HttpClient, private copias: CopiasService, private aviso: AvisoService, private cd: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.copias.albumes().subscribe(as => {
      this.destinos = [...as.filter(a => a.tipo === 'mazo'), ...as.filter(a => a.tipo !== 'mazo')];
      const ultimo = +(localStorage.getItem('magic.ultimoMazo') ?? 0);
      this.destino = this.destinos.find(a => a.id === ultimo)?.id ?? this.destinos[0]?.id ?? null;
    });
  }

  ngOnDestroy(): void {
    this.pararCamara();
    this.worker?.terminate();
  }

  async encenderCamara(): Promise<void> {
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
      this.camara = true;
      this.cd.detectChanges();
      const v = this.video!.nativeElement;
      v.srcObject = this.flujo;
      await v.play();
    } catch {
      this.sinCamara = true;
      this.estado = 'No hay cámara disponible o no has dado permiso. Puedes subir una foto de la carta.';
    }
  }

  pararCamara(): void {
    this.flujo?.getTracks().forEach(t => t.stop());
    this.flujo = null; this.camara = false;
  }

  /** Lee el fotograma actual: solo la franja del nombre dentro del marco guía. */
  async leerCamara(): Promise<void> {
    const v = this.video?.nativeElement;
    if (!v || !v.videoWidth) { return; }
    // El marco guía ocupa el 70 % del ancho, centrado, con proporción de carta
    const ancho = v.videoWidth * 0.7, alto = ancho * 88 / 63;
    const x = (v.videoWidth - ancho) / 2, y = Math.max(0, (v.videoHeight - alto) / 2);
    await this.leer(v, x, y, ancho, alto * 0.13);
  }

  async subirFoto(ev: Event): Promise<void> {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) { return; }
    const img = new Image();
    img.src = URL.createObjectURL(f);
    await img.decode();
    // En una foto, la carta suele llenar el encuadre: el nombre está en la franja de arriba
    await this.leer(img, 0, 0, img.naturalWidth, img.naturalHeight * 0.16);
    URL.revokeObjectURL(img.src);
    (ev.target as HTMLInputElement).value = '';
  }

  private async leer(fuente: CanvasImageSource, x: number, y: number, w: number, h: number): Promise<void> {
    this.leyendo = true; this.encontrada = null; this.estado = 'Leyendo el nombre…';
    try {
      const lienzo = document.createElement('canvas');
      const escala = Math.min(3, 1400 / w);
      lienzo.width = w * escala; lienzo.height = h * escala;
      const ctx = lienzo.getContext('2d')!;
      ctx.filter = 'grayscale(1) contrast(1.6)';
      ctx.drawImage(fuente, x, y, w, h, 0, 0, lienzo.width, lienzo.height);
      if (!this.worker) {
        this.estado = 'Preparando el lector (solo la primera vez)…';
        const m: any = await import('tesseract.js');
        const createWorker = m.createWorker ?? m.default?.createWorker;
        this.worker = await createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/', langPath: '/ocr/lang', gzip: true });
        this.estado = 'Leyendo el nombre…';
      }
      const { data } = await this.worker.recognize(lienzo);
      const lineas: string[] = (data.text as string).split('\n')
        .map(l => l.replace(/[^A-Za-zÀ-ÿ',\- ]/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(l => l.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 3)
        .sort((a, b) => b.length - a.length);
      for (const l of lineas.slice(0, 3)) {
        const c = await this.buscar(l);
        if (c) {
          this.encontrada = c; this.estado = '';
          setTimeout(() => document.querySelector('.resultado')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
          return;
        }
      }
      this.estado = lineas.length ? `He leído «${lineas[0]}», pero no encuentro esa carta. Prueba con más luz o más cerca.` : 'No he podido leer el nombre. Encuadra la parte de arriba de la carta, con buena luz.';
    } catch {
      this.estado = 'El lector ha fallado. Vuelve a intentarlo.';
    } finally {
      this.leyendo = false;
    }
  }

  /** Nombre aproximado en inglés y, si no, nombre impreso en español. */
  private async buscar(texto: string): Promise<any | null> {
    try {
      return await firstValueFrom(this.http.get<any>(`${API}/cards/named`, { params: { fuzzy: texto } }));
    } catch { /* sigue */ }
    try {
      const r = await firstValueFrom(this.http.get<any>(`${API}/cards/search`, { params: { q: `lang:es "${texto.replace(/"/g, '')}"`, unique: 'cards' } }));
      return r.data?.[0] ?? null;
    } catch { return null; }
  }

  anadir(): void {
    const c = this.encontrada, d = this.destinos.find(a => a.id === this.destino);
    if (!c || !d) { return; }
    this.copias.anadir(d.id, c, { idioma: c.lang === 'es' ? 'es' : 'en' }).subscribe({
      next: () => {
        this.anadidas = [{ carta: c, destino: d.nombre }, ...this.anadidas];
        this.aviso.mostrar(`${c.printed_name || c.name} añadida a «${d.nombre}»`);
        this.encontrada = null;
      },
      error: () => this.aviso.mostrar('No se ha podido añadir')
    });
  }

  imagen(c: any): string | undefined { return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal; }
}
