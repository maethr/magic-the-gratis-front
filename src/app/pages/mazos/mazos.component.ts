import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { CompartidoModule } from '../../core/compartido/compartido.module';
import { MisMazosService, MiMazo } from '../../core/services/data/mis-mazos.service';
import { ArchidektService, MazoPopular } from '../../core/services/data/archidekt.service';
import { UsuarioService } from '../../core/services/data/usuario.service';

/** Mazos: los tuyos arriba (abrir, imprimir, probar) y los más vistos de la comunidad debajo. */
@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-mazos',
  templateUrl: './mazos.component.html',
  styleUrls: ['./centro.css']
})
export class MazosComponent implements OnInit {
  mios: MiMazo[] = [];
  cargando = true;
  populares: MazoPopular[] = [];
  arte = MisMazosService.arte;

  constructor(private misMazos: MisMazosService, private archidekt: ArchidektService, public usuarios: UsuarioService) { }

  ngOnInit(): void {
    this.misMazos.lista().subscribe(l => { this.mios = l; this.cargando = false; });
    this.archidekt.mazos(3).subscribe({ next: r => this.populares = r.mazos.filter(m => m.imagen).slice(0, 10), error: () => {} });
  }
}
