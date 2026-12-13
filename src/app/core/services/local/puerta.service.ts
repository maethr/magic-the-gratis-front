import { Injectable } from '@angular/core';

export type Accion = 'guardar';
const CLAVE = 'magic.pendiente';

/**
 * La puerta: aparece cuando un visitante intenta algo que necesita cuenta.
 * Recuerda lo que quería hacer para completarlo al volver.
 */
@Injectable({ providedIn: 'root' })
export class PuertaService {

  abierta = false;
  carta: any = null;
  accion: Accion = 'guardar';
  volver = '/';

  abrir(opciones: { carta?: any; accion: Accion; volver: string }): void {
    this.carta = opciones.carta ?? null;
    this.accion = opciones.accion;
    this.volver = opciones.volver;
    this.abierta = true;
  }

  cerrar(): void {
    this.abierta = false;
  }

  /** Se llama al pulsar Entrar o Crear cuenta. */
  recordar(): void {
    sessionStorage.setItem(CLAVE, JSON.stringify({ accion: this.accion, id: this.carta?.id ?? null }));
    this.abierta = false;
  }

  /** Devuelve la acción pendiente para esta carta, y la borra. */
  tomar(id: string): Accion | null {
    try {
      const p = JSON.parse(sessionStorage.getItem(CLAVE) || 'null');
      if (p && p.id === id) {
        sessionStorage.removeItem(CLAVE);
        return p.accion;
      }
    } catch { }
    return null;
  }
}
