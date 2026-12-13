import { Injectable } from '@angular/core';
import { UsuarioService } from '../data/usuario.service';

export interface Preferencias {
  /** Qué estante sale primero en la colección. */
  primero: 'album' | 'mazo' | 'deseos';
  /** Tamaño de las cartas en los resultados de búsqueda. */
  densidad: 'comoda' | 'compacta';
  /** Papel por defecto al imprimir proxies. */
  papel: 'A4' | 'letter';
  /** Menos animaciones aunque el sistema no lo pida. */
  movimiento: 'normal' | 'reducido';
  /** Adónde ir al entrar. */
  inicio: '/' | '/coleccion' | '/buscar';
  /** Al buscar, probar también con nombres impresos en español. */
  espanol: boolean;
}

const BASE: Preferencias = { primero: 'album', densidad: 'comoda', papel: 'A4', movimiento: 'normal', inicio: '/coleccion', espanol: true };
const CLAVE = 'magic.preferencias';

/**
 * Preferencias de la interfaz. Se guardan en el navegador para pintar al instante
 * y en la cuenta para que te sigan a otro dispositivo.
 */
@Injectable({ providedIn: 'root' })
export class PreferenciasService {
  private v: Preferencias;

  constructor(private usuarios: UsuarioService) {
    let local: Partial<Preferencias> = {};
    try { local = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { /* vacío */ }
    let cuenta: Partial<Preferencias> = {};
    try { cuenta = JSON.parse((usuarios.usuario as any).preferencias || '{}'); } catch { /* vacío */ }
    this.v = { ...BASE, ...local, ...cuenta };
    this.aplicar();
  }

  get valor(): Preferencias { return this.v; }

  /** Al iniciar sesión: lo guardado en la cuenta manda sobre lo local. */
  desdeCuenta(json: string | null | undefined): void {
    if (!json) { return; }
    try { this.v = { ...this.v, ...JSON.parse(json) }; this.aplicar(); } catch { /* ignora */ }
  }

  cambiar(cambios: Partial<Preferencias>): void {
    this.v = { ...this.v, ...cambios };
    this.aplicar();
    const u = this.usuarios.usuario;
    if (this.usuarios.logueado) {
      this.usuarios.update(u.username, { preferencias: JSON.stringify(this.v) } as any).subscribe({ error: () => { /* se queda en local */ } });
    }
  }

  restablecer(): void { this.cambiar({ ...BASE }); }

  private aplicar(): void {
    localStorage.setItem(CLAVE, JSON.stringify(this.v));
    localStorage.setItem('densidad', this.v.densidad);
    document.documentElement.classList.toggle('sin-movimiento', this.v.movimiento === 'reducido');
  }
}
