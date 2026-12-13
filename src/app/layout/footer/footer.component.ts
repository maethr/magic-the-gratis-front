import { Component, ChangeDetectionStrategy } from '@angular/core';

/** Pie con las fuentes de los datos y el aviso de que no es una web oficial. */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-pie',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.css']
})
export class FooterComponent {
  readonly anio = new Date().getFullYear();
}
