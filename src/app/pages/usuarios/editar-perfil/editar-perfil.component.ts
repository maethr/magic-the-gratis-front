import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { dialogo } from 'src/app/core/util/dialogo';
import { AvisoService } from '../../../core/services/local/aviso.service';
import { Usuario } from '../../../core/models/usuario';
import { UsuarioService } from '../../../core/services/data/usuario.service';


import { CompartidoModule } from '../../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-editar-perfil',
  templateUrl: './editar-perfil.component.html',
  styleUrls: ['./editar-perfil.component.css']
})
export class EditarPerfilComponent implements OnInit {

  usuario: Usuario;
  usuarioEditado: Usuario;
  errores: string[];
  passwordConfirmada = '';
  passwordActual = '';
  error: string | null = null;
  guardando = false;

  /** Las cuentas creadas con Google no tienen contraseña hasta que crean una. */
  get tieneClave(): boolean { return (this.usuario as any)?.tieneClave !== false; }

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
      dialogo('No hay cambios', 'Escribe en el campo que quieras cambiar.', 'info');
      return;
    }
    this.error = null;
    if (cambios.password) {
      if (cambios.password.length < 8) { this.error = 'La contraseña nueva necesita al menos ocho caracteres.'; return; }
      if (cambios.password !== this.passwordConfirmada) { this.error = 'Escribe la misma contraseña nueva en los dos campos.'; return; }
      if (this.tieneClave) {
        if (!this.passwordActual) { this.error = 'Escribe tu contraseña actual para poder cambiarla.'; return; }
        cambios.passwordActual = this.passwordActual;
      }
    }
    this.guardando = true;
    this.usuarioService.update(this.usuario.username, cambios).subscribe({
      next: response => {
        this.usuario = response;
        this.usuarioService.guardarUsuario(this.usuario);
        this.aviso.mostrar(cambios.password ? 'Contraseña cambiada' : 'Perfil guardado');
        this.router.navigate(['/perfil']);
      },
      error: err => {
        this.guardando = false;
        this.error = err?.error?.mensaje ?? 'No se han podido guardar los cambios. Inténtalo de nuevo.';
      }
    });
  }

}
