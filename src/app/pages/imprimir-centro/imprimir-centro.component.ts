import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { CompartidoModule } from '../../core/compartido/compartido.module';
import { ColaService } from '../../core/services/local/cola.service';
import { MisMazosService, MiMazo } from '../../core/services/data/mis-mazos.service';
import { UsuarioService } from '../../core/services/data/usuario.service';

/** Imprimir: tu cola de cartas sueltas y tus mazos, todo a un clic de la hoja A4. */
@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-imprimir-centro',
  templateUrl: './imprimir-centro.component.html',
  styleUrls: ['../mazos/centro.css', './imprimir-centro.component.css']
})
export class ImprimirCentroComponent implements OnInit {
  mazos: MiMazo[] = [];
  arte = MisMazosService.arte;

  constructor(public cola: ColaService, private misMazos: MisMazosService, public usuarios: UsuarioService) { }

  ngOnInit(): void { this.misMazos.lista().subscribe(l => this.mazos = l.filter(m => m.cartas)); }

  hojas(n: number): number { return Math.ceil(n / 9); }

  vaciar(): void { if (confirm('¿Vaciar la cola de impresión?')) { this.cola.vaciar(); } }
}
