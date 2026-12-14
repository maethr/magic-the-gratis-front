import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from "../../../core/models/usuario";
import { UsuarioService } from '../../../core/services/data/usuario.service';
import { Router, ActivatedRoute } from '@angular/router';
import { dialogo } from 'src/app/core/util/dialogo';
import { tap } from 'rxjs/operators';

import { CompartidoModule } from '../../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-usuarios',
  templateUrl: './usuarios.component.html',
  styleUrls: ['./usuarios.component.css']
})
export class UsuariosComponent implements OnInit {

  usuario: Usuario;
  usuarios: Usuario[];
  paginador: any;

  constructor(
    private usuarioService: UsuarioService,
    private activatedRoute: ActivatedRoute
  ) { }

  /*  ngOnInit(){
      this.usuarioService.getUsuarios().pipe(tap(usuarios=>this.usuarios=usuarios)).subscribe();
    }*/

  ngOnInit() {
    this.activatedRoute.paramMap.subscribe(params => {
      let pagina: number = +params.get('page');
      if (!pagina) {
        pagina = 0;
      }
      this.usuarioService.getUsuarios(pagina)
        .pipe(
          tap((response: any) => {
            this.usuarios = response.content as Usuario[];
            this.paginador = response;
            console.log('UsuarioComponent: tap 3');
            (response.content as Usuario[]).forEach(usuario => {
              console.log(usuario);
            });
          })
        ).subscribe();
    });
  }

  delete(usuario: Usuario): void {
    dialogo({
      title: `¿Borrar a ${usuario.username}?`,
      text: 'Se borran también sus álbumes. No se puede deshacer.',
      showCancelButton: true,
      confirmButtonText: 'Borrar usuario',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(result => {
      if (result.isConfirmed) {
        this.usuarioService.delete(usuario.username).subscribe(() => {
          this.usuarios = this.usuarios.filter(u => u !== usuario);
        });
      }
    });
  }
}
