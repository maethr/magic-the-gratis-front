import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Carta } from 'src/app/core/models/carta';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-carta-mini',
  templateUrl: './carta-mini.component.html',
  styleUrls: ['./carta-mini.component.css']
})
export class CartaMiniComponent implements OnInit {

  @Input('carta') carta: Carta;

  constructor() { }

  ngOnInit(): void {
  }

}
