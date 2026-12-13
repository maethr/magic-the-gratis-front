import { Component, ElementRef, Input, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Carta } from 'src/app/core/models/carta';
import { TinteService } from 'src/app/core/services/local/tinte.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-carta-mini',
  templateUrl: './carta-mini.component.html',
  styleUrls: ['./carta-mini.component.css']
})
export class CartaMiniComponent {

  @Input('carta') carta: Carta;
  @ViewChild('cuerpo', { read: ElementRef }) cuerpo: ElementRef<HTMLElement>;

  constructor(public tinte: TinteService) { }

  get imagen(): string | undefined {
    return this.carta?.image_uris?.normal ?? this.carta?.card_faces?.[0]?.image_uris?.normal;
  }

  get coste(): string | undefined {
    return this.carta?.mana_cost || this.carta?.card_faces?.[0]?.mana_cost;
  }

  /** La carta pulsada es la que vuela hasta su ficha (View Transitions). */
  elegir(): void {
    document.querySelectorAll<HTMLElement>('.mini__carta').forEach(el => el.style.removeProperty('view-transition-name'));
    this.cuerpo?.nativeElement.style.setProperty('view-transition-name', 'carta-activa');
  }
}
