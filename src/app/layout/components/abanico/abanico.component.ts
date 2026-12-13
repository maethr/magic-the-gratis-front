import { Component, ElementRef, ChangeDetectionStrategy, OnDestroy } from '@angular/core';
import { TinteService } from 'src/app/core/services/local/tinte.service';

interface CartaAbanico { nombre: string; color: string; }

/**
 * Una mano de cinco cartas, una por color. Al pasar por encima de una,
 * toda la interfaz se tiñe de su maná.
 */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-abanico',
  templateUrl: './abanico.component.html',
  styleUrls: ['./abanico.component.css']
})
export class AbanicoComponent implements OnDestroy {

  cartas: CartaAbanico[] = [
    { nombre: 'Serra Angel', color: 'W' },
    { nombre: 'Force of Will', color: 'U' },
    { nombre: 'Thoughtseize', color: 'B' },
    { nombre: 'Lightning Bolt', color: 'R' },
    { nombre: 'Llanowar Elves', color: 'G' },
  ];

  constructor(private el: ElementRef<HTMLElement>, public tinte: TinteService) { }

  imagen(nombre: string): string {
    return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(nombre)}&format=image&version=normal`;
  }

  mover(e: PointerEvent): void {
    const caja = this.el.nativeElement.getBoundingClientRect();
    const s = this.el.nativeElement.style;
    s.setProperty('--px', ((e.clientX - caja.left) / caja.width - 0.5).toFixed(3));
    s.setProperty('--py', ((e.clientY - caja.top) / caja.height - 0.5).toFixed(3));
  }

  soltar(): void {
    const s = this.el.nativeElement.style;
    s.setProperty('--px', '0');
    s.setProperty('--py', '0');
    this.tinte.reset();
  }

  ngOnDestroy(): void {
    this.tinte.reset();
  }
}
