import { Directive, ElementRef, HostListener, Input, NgZone, OnDestroy } from '@angular/core';

/**
 * Trata una carta como un objeto físico: se inclina hacia el puntero y su
 * lámina refleja la luz. Escribe variables CSS (--rx, --ry, --mx, --my,
 * --brillo) que pinta la clase global .lamina.
 */
@Directive({
  standalone: false,
  selector: '[appLamina]',
  host: { class: 'lamina' }
})
export class LaminaDirective implements OnDestroy {

  /** Cuánto se inclina: 1 es el giro completo; las miniaturas usan menos. */
  @Input('appLamina') set intensidad(v: number | string | null | undefined) { this.fuerza = v === '' || v == null ? 1 : +v; }
  private fuerza = 1;

  private marco = 0;
  private readonly quieto = matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches;

  constructor(private el: ElementRef<HTMLElement>, private zone: NgZone) { }

  @HostListener('pointermove', ['$event'])
  mover(e: PointerEvent): void {
    if (this.quieto) { return; }
    const caja = this.el.nativeElement.getBoundingClientRect();
    const x = (e.clientX - caja.left) / caja.width;
    const y = (e.clientY - caja.top) / caja.height;
    cancelAnimationFrame(this.marco);
    this.zone.runOutsideAngular(() => {
      this.marco = requestAnimationFrame(() => {
        const s = this.el.nativeElement.style;
        s.setProperty('--rx', `${(0.5 - y) * 16 * this.fuerza}deg`);
        s.setProperty('--ry', `${(x - 0.5) * 18 * this.fuerza}deg`);
        s.setProperty('--mx', `${x * 100}%`);
        s.setProperty('--my', `${y * 100}%`);
        s.setProperty('--brillo', '1');
        this.el.nativeElement.classList.add('lamina--viva');
      });
    });
  }

  @HostListener('pointerleave')
  soltar(): void {
    cancelAnimationFrame(this.marco);
    const el = this.el.nativeElement;
    el.classList.remove('lamina--viva');
    ['--rx', '--ry', '--brillo'].forEach(p => el.style.removeProperty(p));
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.marco);
  }
}
