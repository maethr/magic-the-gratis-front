import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from '../../../core/models/usuario'
import { UsuarioService } from '../../../core/services/data/usuario.service';
import { ActivatedRoute, Router } from '@angular/router';
import { AvisoService } from '../../../core/services/local/aviso.service';

import { CompartidoModule } from '../../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-crear-perfil',
  templateUrl: './crear-perfil.component.html',
  styleUrls: ['./crear-perfil.component.css']
})
export class CrearPerfilComponent implements OnInit {

  usuario: Usuario;
  error: string | null = null;
  creando = false;
  passwordConfirmada: string;

  constructor(
    private usuarioService: UsuarioService,
    private router: Router,
    private ruta: ActivatedRoute,
    private aviso: AvisoService
  ) { }

  volver = '/coleccion';

  ngOnInit() {
    this.usuario = new Usuario();
    this.volver = this.ruta.snapshot.queryParamMap.get('volver') || '/coleccion';
  }

  create(): void {
    this.error = null;
    const u = this.usuario;
    if (!u.username || u.username.length < 3) { this.error = 'Falta el usuario: escribe al menos tres caracteres.'; return; }
    if (!u.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email)) { this.error = 'Falta el correo electrónico: sirve para recuperar la cuenta.'; return; }
    if (!u.password || u.password.length < 8) { this.error = 'Falta la contraseña: usa al menos ocho caracteres.'; return; }
    if (this.usuario.password != this.passwordConfirmada) {
      this.error = 'Las dos contraseñas tienen que ser iguales.';
      return;
    }
    this.creando = true;
    this.usuarioService.create(this.usuario).subscribe({
      next: usuario => {
        this.router.navigateByUrl(this.volver);
        this.aviso.mostrar(`Bienvenido, ${usuario.nombre || usuario.username}. Tu colección ya está abierta.`);
      },
      error: e => {
        this.creando = false;
        this.error = e?.error?.mensaje
          ? e.error.mensaje + '.'
          : 'No se ha podido crear la cuenta. Inténtalo de nuevo en un momento.';
        if (e?.status === 412) { this.error = 'Ese nombre de usuario ya está cogido: prueba con otro.'; }
      }
    });
  }


  trasGoogle(usuario: Usuario): void {
    this.router.navigateByUrl(this.volver);
    this.aviso.mostrar(`Bienvenido, ${usuario.nombre || usuario.username}`);
  }
}
