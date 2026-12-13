import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from '../../../core/models/usuario'
import { UsuarioService } from '../../../core/services/data/usuario.service';
import { Router } from '@angular/router';
import { Md5 } from 'ts-md5';
import { AvisoService } from '../../../core/services/local/aviso.service';

@Component({
  standalone: false,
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
    private aviso: AvisoService
  ) { }

  ngOnInit() {
    this.usuario = new Usuario();
  }

  create(): void {
    this.error = null;
    if (!this.usuario.username || this.usuario.username.length < 3 || !this.usuario.password || this.usuario.password.length < 3) {
      this.error = 'El usuario y la contraseña necesitan al menos tres caracteres.';
      return;
    }
    if (this.usuario.password != this.passwordConfirmada) {
      this.error = 'Las dos contraseñas tienen que ser iguales.';
      return;
    }
    this.creando = true;
    this.usuarioService.create(this.usuario).subscribe({
      next: usuario => {
        this.router.navigate(['/login']);
        this.aviso.mostrar(`Cuenta creada. Entra como ${usuario?.username ?? this.usuario.username}.`);
      },
      error: () => {
        this.creando = false;
        this.error = 'No se ha podido crear la cuenta. Puede que ese usuario ya exista: prueba con otro.';
      }
    });
  }

}
