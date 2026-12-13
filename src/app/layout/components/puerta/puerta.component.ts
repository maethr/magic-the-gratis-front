import { Component, ChangeDetectionStrategy, ElementRef, ViewChild, DoCheck } from '@angular/core';
import { PuertaService } from 'src/app/core/services/local/puerta.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-puerta',
  templateUrl: './puerta.component.html',
  styleUrls: ['./puerta.component.css']
})
export class PuertaComponent implements DoCheck {

  @ViewChild('dialogo', { static: true }) dialogo!: ElementRef<HTMLDialogElement>;

  constructor(public puerta: PuertaService) { }

  ngDoCheck(): void {
    const d = this.dialogo.nativeElement;
    if (this.puerta.abierta && !d.open) { d.showModal(); }
    if (!this.puerta.abierta && d.open) { d.close(); }
  }

  get imagen(): string | null {
    const c = this.puerta.carta;
    return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal ?? null;
  }

  fuera(e: MouseEvent): void {
    if (e.target === this.dialogo.nativeElement) { this.puerta.cerrar(); }
  }
}
