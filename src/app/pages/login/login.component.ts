import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from "../../core/models/usuario";
import { UsuarioService } from '../../core/services/data/usuario.service';
import { Router, ActivatedRoute } from '@angular/router';
import { AvisoService } from '../../core/services/local/aviso.service';
import { Md5 } from 'ts-md5';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {

  usuario: Usuario;

  error: string | null = null;
  entrando = false;

  constructor(
    private usuarioService: UsuarioService,
    private router: Router,
    private aviso: AvisoService
  ) {
    this.usuario = new Usuario();
  }

  ngOnInit(): void {
  }

  cerrarSesion(): void {
    localStorage.removeItem('usuariologueado');
  }

  loguear(): void {
    this.error = null;
    if (!this.usuario.username || !this.usuario.password) {
      this.error = 'Escribe tu usuario y tu contraseña.';
      return;
    }
    this.entrando = true;
    this.usuarioService.getUsuarioLogin(this.usuario).subscribe({
      next: response => {
        this.usuarioService.guardarUsuario(response.usuario);
        this.router.navigate(['/coleccion']);
        this.aviso.mostrar(`Hola, ${response.usuario.username}`);
      },
      error: () => {
        this.entrando = false;
        this.error = 'Ese usuario y esa contraseña no coinciden. Revísalos e inténtalo de nuevo.';
      }
    });
  }

  getThisUsuarioLogueado() {
    return this.usuario;
  }
}
