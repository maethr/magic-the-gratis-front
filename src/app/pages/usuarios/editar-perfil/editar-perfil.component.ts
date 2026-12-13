import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { AvisoService } from '../../../core/services/local/aviso.service';
import { Md5 } from 'ts-md5';
import { Usuario } from '../../../core/models/usuario';
import { UsuarioService } from '../../../core/services/data/usuario.service';


@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-editar-perfil',
  templateUrl: './editar-perfil.component.html',
  styleUrls: ['./editar-perfil.component.css']
})
export class EditarPerfilComponent implements OnInit {

  usuario: Usuario;
  usuarioEditado: Usuario;
  errores: string[];
  passwordConfirmada: string;

  constructor(
    private usuarioService: UsuarioService,
    private router: Router,
    private aviso: AvisoService
  ) {
    this.usuario = usuarioService.usuario;
    this.usuarioEditado = new Usuario();
  }

  ngOnInit(): void {
  }

  editar(): void {
    const cambios: any = {};
    for (const [k, v] of Object.entries(this.usuarioEditado)) {
      if (typeof v === 'string' && v.trim()) { cambios[k] = v.trim(); }
    }
    if (!Object.keys(cambios).length) {
      Swal.fire('No hay cambios', 'Escribe en el campo que quieras cambiar.', 'info');
      return;
    }
    if (cambios.password && cambios.password !== this.passwordConfirmada) {
      Swal.fire('Las contraseñas no coinciden', 'Escribe la misma contraseña nueva en los dos campos.', 'error');
      return;
    }
    this.usuarioService.update(this.usuario.username, cambios).subscribe(response => {
      this.usuario = response;
      this.usuarioService.guardarUsuario(this.usuario);
      this.aviso.mostrar('Perfil guardado');
      this.router.navigate(['/perfil']);
    });
  }

}
