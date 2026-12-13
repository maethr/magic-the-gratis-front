import { Component, ElementRef, EventEmitter, NgZone, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Usuario } from 'src/app/core/models/usuario';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';

declare const google: any;

let script: Promise<void> | null = null;
/** Carga una sola vez la librería «Sign in with Google» (Google Identity Services). */
function cargarGis(): Promise<void> {
  if (!script) {
    script = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true; s.defer = true;
      s.onload = () => ok(); s.onerror = () => { script = null; mal(); };
      document.head.appendChild(s);
    });
  }
  return script;
}

/**
 * Botón «Continuar con Google». Solo aparece si el back tiene un ID de cliente configurado.
 * Google devuelve un token de identidad que el back comprueba antes de abrir la sesión.
 */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-boton-google',
  template: `
    <div class="google" *ngIf="activo">
      <p class="google__o" aria-hidden="true"><span>o</span></p>
      <div #hueco class="google__hueco"></div>
      <p class="campo__error" *ngIf="error" role="alert">{{ error }}</p>
    </div>`,
  styles: [`
    .google { display: grid; gap: .9rem; justify-items: start; margin-top: 1.25rem; }
    .google__o { margin: 0; width: 100%; display: flex; align-items: center; gap: .75rem; color: var(--ceniza); font-size: var(--s-1); }
    .google__o::before, .google__o::after { content: ''; flex: 1; height: 1px; background: var(--linea); }
    .google__hueco { min-height: 44px; }
  `]
})
export class BotonGoogleComponent implements OnInit {
  @Output() entrado = new EventEmitter<Usuario>();
  @ViewChild('hueco') hueco?: ElementRef<HTMLElement>;
  activo = false;
  error: string | null = null;

  constructor(private usuarios: UsuarioService, private zone: NgZone) { }

  ngOnInit(): void {
    this.usuarios.configGoogle().subscribe({
      next: id => {
        if (!id) { return; }
        this.activo = true;
        cargarGis().then(() => this.pintar(id)).catch(() => this.error = 'No se ha podido cargar el botón de Google. Revisa la conexión o un bloqueador de anuncios.');
      },
      error: () => { /* sin back o sin Google: no se muestra */ }
    });
  }

  private pintar(clientId: string): void {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (r: { credential: string }) => this.zone.run(() => this.entrar(r.credential)),
      ux_mode: 'popup',
      context: 'signin',
    });
    setTimeout(() => {
      if (!this.hueco) { return; }
      google.accounts.id.renderButton(this.hueco.nativeElement, {
        theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es', logo_alignment: 'left', width: 300,
      });
    });
  }

  private entrar(credential: string): void {
    this.error = null;
    this.usuarios.loginGoogle(credential).subscribe({
      next: u => this.entrado.emit(u),
      error: e => this.error = e?.error?.mensaje ?? 'No se ha podido entrar con Google. Inténtalo de nuevo.'
    });
  }
}
