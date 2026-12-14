import { urlAvatar } from 'src/app/pages/usuarios/perfil/usuario-detalle.component';
import { ChangeDetectionStrategy } from '@angular/core';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { ColaService } from 'src/app/core/services/local/cola.service';
import { dialogo } from 'src/app/core/util/dialogo';


@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent {

  constructor(
    public usuarioService: UsuarioService,
    private router: Router,
    private aviso: AvisoService,
    public cola: ColaService
  ) { }

  /** Páginas que cuelgan de cada sección, para marcarla activa. */
  get enMazos(): boolean { return /^\/(mazo\/|mazos-populares|importar)/.test(this.router.url); }
  get enBuscar(): boolean { return /^\/(carta\/|ediciones)/.test(this.router.url); }
  get enJugar(): boolean { return this.router.url.startsWith('/partida'); }
  get logueado(): boolean { return this.usuarioService.logueado; }
  get avatar(): string | null { return urlAvatar(this.usuarioService.usuario.avatar); }
  get admin(): boolean { return this.usuarioService.admin; }
  get volver(): string { return this.router.url.startsWith('/login') || this.router.url.startsWith('/crearCuenta') ? '/' : this.router.url; }

  logOut(): void {
    dialogo({
      title: '¿Cerrar la sesión?',
      text: 'Tus álbumes se quedan guardados.',
      showCancelButton: true,
      confirmButtonText: 'Cerrar sesión',
      cancelButtonText: 'Seguir aquí',
      reverseButtons: true
    }).then((result) => {
      if (result.isConfirmed) {
        this.usuarioService.logout().subscribe({ complete: () => {
          this.router.navigate(['/']);
          this.aviso.mostrar('Sesión cerrada. Hasta pronto.');
        }, error: () => this.router.navigate(['/']) });
      }
    });
  }
}
