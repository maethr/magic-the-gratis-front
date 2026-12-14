import { ColaService } from 'src/app/core/services/local/cola.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { Router } from '@angular/router';
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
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

  @Input('carta') carta: Carta & { printed_name?: string; [k: string]: any };
  /** Copias que representa esta miniatura (en un álbum). */
  @Input() cantidad?: number;
  @Input() acabado?: string;
  /** Id de la copia en la colección: abre la ficha en modo «tu copia». */
  @Input() localId?: number;
  /** Copias que ya tienes de esta impresión (en el buscador). */
  @Input() tengo = 0;
  /** Las primeras de la página se piden enseguida: son lo primero que se ve. */
  @Input() prioridad = false;
  /** Muestra el botón de añadir rápido. */
  @Input() rapido = false;
  @Output() anadir = new EventEmitter<{ carta: any; origen: HTMLElement }>();

  get enlace(): any[] {
    const local = this.localId ?? (this.carta as any)?.local_id;
    return local ? ['/carta', this.carta.id, local] : ['/carta', this.carta.id];
  }

  pulsarAnadir(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    this.anadir.emit({ carta: this.carta, origen: this.cuerpo?.nativeElement });
  }
  @ViewChild('cuerpo', { read: ElementRef }) cuerpo: ElementRef<HTMLElement>;

  constructor(public tinte: TinteService, private cola: ColaService, private aviso: AvisoService, private router: Router) { }

  get enHoja(): number { return this.cola.cuantas(this.carta?.id); }

  aLaHoja(e: Event): void {
    e.preventDefault(); e.stopPropagation();
    this.cola.anadir(this.carta);
    this.aviso.mostrar(`A la hoja: llevas ${this.cola.total} ${this.cola.total === 1 ? 'carta' : 'cartas'}.`, 4000,
      { texto: 'Ver la hoja', hacer: () => this.router.navigateByUrl('/imprimir') });
  }

  get imagen(): string | undefined {
    const c = this.carta;
    // Scryfall pone una imagen de relleno a las impresiones sin escanear (muchas en español): se enseña la inglesa
    if (c && (c.image_status === 'placeholder' || c.image_status === 'missing') && c.lang !== 'en' && c.set && c.collector_number) {
      return `https://api.scryfall.com/cards/${encodeURIComponent(c.set)}/${encodeURIComponent(c.collector_number)}/en?format=image&version=normal`;
    }
    return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal;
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
