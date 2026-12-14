import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from "../../core/models/usuario";
import { UsuarioService } from '../../core/services/data/usuario.service';
import { Router, ActivatedRoute } from '@angular/router';
import { AvisoService } from '../../core/services/local/aviso.service';

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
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
    private aviso: AvisoService,
    private prefs: PreferenciasService
  ) {
    this.usuario = new Usuario();
  }

  volver = '/coleccion';

  ngOnInit(): void {
    this.volver = this.ruta.snapshot.queryParamMap.get('volver') || '/coleccion';
    if (this.usuarioService.logueado) { this.router.navigateByUrl(this.volver); }
  }

  /** Mismo final que el login normal: preferencias de la cuenta y adonde corresponda. */
  trasGoogle(usuario: Usuario): void {
    this.prefs.desdeCuenta(usuario.preferencias);
    const pedida = this.ruta.snapshot.queryParamMap.get('volver');
    this.router.navigateByUrl(pedida && pedida !== '/' ? pedida : this.prefs.valor.inicio);
    this.aviso.mostrar(`Hola, ${usuario.nombre || usuario.username}`);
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
        // Las preferencias guardadas en la cuenta deciden adónde ir si no venías de una página concreta
        this.prefs.desdeCuenta(usuario.preferencias);
        const pedida = this.ruta.snapshot.queryParamMap.get('volver');
        this.router.navigateByUrl(pedida && pedida !== '/' ? pedida : this.prefs.valor.inicio);
        this.aviso.mostrar(`Hola, ${usuario.nombre || usuario.username}`);
      },
      error: () => {
        this.entrando = false;
        this.error = 'Ese usuario y esa contraseña no coinciden. Revísalos e inténtalo de nuevo.';
      }
    });
  }
}
