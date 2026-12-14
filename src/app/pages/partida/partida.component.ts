import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';

interface Jugador { nombre: string; color: string; vidas: number; veneno: number; dano: number[]; }
interface Estado { formato: 20 | 40; jugadores: Jugador[]; }

const COLORES = ['W', 'U', 'B', 'R', 'G', 'C'];
const CLAVE = 'magic.partida';

/**
 * Contador para jugar en la mesa: el móvil en el centro, cada panel mirando a su jugador.
 * Se guarda solo en este dispositivo para no perder la partida al recargar.
 */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-partida',
  templateUrl: './partida.component.html',
  styleUrls: ['./partida.component.css']
})
export class PartidaComponent implements OnInit, OnDestroy {
  estado: Estado = this.nueva(4, 40);
  jugando = false;
  /** Jugador cuyo daño de comandante se está viendo. */
  danoDe: number | null = null;
  sorteando = false;
  /** Nombre de quien empieza, al acabar el sorteo. */
  empieza: string | null = null;
  elegido: number | null = null;
  /** Cambio reciente por jugador, para enseñar «−3» un momento. */
  cambio: (number | null)[] = [];
  private relojes: any[] = [];
  private bloqueo: any = null;

  constructor(private cd: ChangeDetectorRef) { }

  ngOnInit(): void {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
      if (g?.jugadores?.length >= 2) { this.estado = g; }
    } catch { /* partida nueva */ }
    document.addEventListener('visibilitychange', this.alVolver);
    this.orientacion.addEventListener('change', this.alGirar);
  }

  /** Al volver a la pestaña el navegador suelta el bloqueo de pantalla: se pide otra vez. */
  private alVolver = () => { if (this.jugando && document.visibilityState === 'visible') { this.mantenerPantalla(); } };

  ngOnDestroy(): void { this.soltarPantalla(); document.removeEventListener('visibilitychange', this.alVolver); this.orientacion.removeEventListener('change', this.alGirar); }

  private nueva(n: number, formato: 20 | 40): Estado {
    return { formato, jugadores: Array.from({ length: n }, (_, i) => ({ nombre: `Jugador ${i + 1}`, color: COLORES[i % COLORES.length], vidas: formato, veneno: 0, dano: Array(n).fill(0) })) };
  }

  get n(): number { return this.estado.jugadores.length; }
  get commander(): boolean { return this.estado.formato === 40; }

  preparar(n: number, formato: 20 | 40): void {
    const nombres = this.estado.jugadores.map(j => j.nombre);
    this.estado = this.nueva(n, formato);
    this.estado.jugadores.forEach((j, i) => { if (nombres[i] && !/^Jugador \d$/.test(nombres[i])) { j.nombre = nombres[i]; } });
    this.guardar();
  }

  empezar(): void {
    this.jugando = true;
    this.estado.jugadores.forEach(j => { j.vidas = this.estado.formato; j.veneno = 0; j.dano = Array(this.n).fill(0); });
    this.guardar();
    this.mantenerPantalla();
  }

  seguir(): void { this.jugando = true; this.mantenerPantalla(); }

  salir(): void { this.jugando = false; this.danoDe = null; this.soltarPantalla(); }

  get enCurso(): boolean { return this.estado.jugadores.some(j => j.vidas !== this.estado.formato || j.veneno || j.dano.some(d => d)); }

  vidas(i: number, d: number): void {
    const j = this.estado.jugadores[i];
    j.vidas += d;
    this.marcar(i, d);
    navigator.vibrate?.(8);
    this.guardar();
  }

  veneno(i: number, d: number): void {
    const j = this.estado.jugadores[i];
    j.veneno = Math.max(0, j.veneno + d);
    this.guardar();
  }

  /** Daño de comandante que recibe i del comandante de k (también resta vidas). */
  dano(i: number, k: number, d: number): void {
    const j = this.estado.jugadores[i];
    if (j.dano[k] + d < 0) { return; }
    j.dano[k] += d;
    this.vidas(i, -d);
  }

  private marcar(i: number, d: number): void {
    this.cambio[i] = (this.cambio[i] ?? 0) + d;
    clearTimeout(this.relojes[i]);
    this.relojes[i] = setTimeout(() => { this.cambio[i] = null; this.cd.detectChanges(); }, 1600);
  }

  /** El mayor daño de comandante recibido de un solo rival. */
  maxDano(j: Jugador): number { return Math.max(0, ...j.dano); }

  fuera(j: Jugador): boolean { return j.vidas <= 0 || j.veneno >= 10 || j.dano.some(d => d >= 21); }

  motivo(j: Jugador): string {
    return j.veneno >= 10 ? 'Envenenado' : j.dano.some(d => d >= 21) ? '21 de comandante' : 'Sin vidas';
  }

  colorSiguiente(j: Jugador): void { j.color = COLORES[(COLORES.indexOf(j.color) + 1) % COLORES.length]; this.guardar(); }

  /** Sorteo de quién empieza: el foco pasa de jugador en jugador y se para en uno. */
  sortear(): void {
    if (this.sorteando) { return; }
    this.sorteando = true; this.empieza = null;
    const final = crypto.getRandomValues(new Uint32Array(1))[0] % this.n;
    const vueltas = this.n * 3 + final;
    let paso = 0;
    const tic = () => {
      this.elegido = paso % this.n; this.cd.detectChanges();
      if (paso++ < vueltas) { setTimeout(tic, 60 + paso * 9); } else {
        this.sorteando = false; this.empieza = this.estado.jugadores[final].nombre; navigator.vibrate?.([30, 40, 30]); this.cd.detectChanges();
        setTimeout(() => { this.elegido = null; this.empieza = null; this.cd.detectChanges(); }, 4000);
      }
    };
    tic();
  }

  /** Giro de cada panel para que mire a su jugador alrededor de la mesa. */
  giro(i: number): number {
    const n = this.n;
    if (n === 2) { return i === 0 ? 180 : 0; }
    // Con el móvil en vertical en el centro de la mesa, los de los lados miran a su borde
    if (n === 3) { return this.vertical ? [180, 90, 270][i] : (i === 0 ? 180 : 0); }
    if (n === 4) { return this.vertical ? (i % 2 ? 270 : 90) : (i < 2 ? 180 : 0); }
    // Cinco y seis: tres arriba y el resto abajo
    return i < 3 ? 180 : 0;
  }
  /** Pantalla en vertical (móvil): permite sentar jugadores a los lados. */
  vertical = matchMedia('(orientation: portrait)').matches;
  private orientacion = matchMedia('(orientation: portrait)');
  private alGirar = (e: MediaQueryListEvent) => { this.vertical = e.matches; this.cd.detectChanges(); };

  /** Si el panel mira a un lado (90° o 270°): su contenido va girado y con el ancho y alto cambiados. */
  deLado(i: number): boolean { return this.giro(i) % 180 !== 0; }
  /** Símbolo de maná del color del jugador, el mismo que se ve en las cartas. */
  simbolo(color: string): string { return `https://svgs.scryfall.io/card-symbols/${color}.svg`; }

  guardar(): void { localStorage.setItem(CLAVE, JSON.stringify(this.estado)); }

  private async mantenerPantalla(): Promise<void> {
    try { this.bloqueo = await (navigator as any).wakeLock?.request('screen'); } catch { /* sin bloqueo */ }
  }
  private soltarPantalla(): void { this.bloqueo?.release?.(); this.bloqueo = null; }

  porIndice(i: number): number { return i; }
}
