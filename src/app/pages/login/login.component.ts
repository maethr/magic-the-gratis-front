import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from "../../core/models/usuario";
import { UsuarioService } from '../../core/services/data/usuario.service';
import { Router, ActivatedRoute } from '@angular/router';
import { AvisoService } from '../../core/services/local/aviso.service';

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
    private ruta: ActivatedRoute,
    private aviso: AvisoService
  ) {
    this.usuario = new Usuario();
  }

  volver = '/coleccion';

  ngOnInit(): void {
    this.volver = this.ruta.snapshot.queryParamMap.get('volver') || '/coleccion';
    if (this.usuarioService.logueado) { this.router.navigateByUrl(this.volver); }
  }

  loguear(): void {
    this.error = null;
    if (!this.usuario.username || !this.usuario.password) {
      this.error = 'Escribe tu usuario y tu contraseña.';
      return;
    }
    this.entrando = true;
    this.usuarioService.login(this.usuario.username.trim(), this.usuario.password).subscribe({
      next: usuario => {
        this.router.navigateByUrl(this.volver);
        this.aviso.mostrar(`Hola, ${usuario.nombre || usuario.username}`);
      },
      error: () => {
        this.entrando = false;
        this.error = 'Ese usuario y esa contraseña no coinciden. Revísalos e inténtalo de nuevo.';
      }
    });
  }
}
