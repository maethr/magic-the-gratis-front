import { Injectable } from '@angular/core';

/** Avisos breves que confirman una acción («Guardada en Rojos»). */
@Injectable({ providedIn: 'root' })
export class AvisoService {

  mensaje: string | null = null;
  private temporizador: any;

  mostrar(mensaje: string, ms = 3200): void {
    clearTimeout(this.temporizador);
    this.mensaje = null;
    setTimeout(() => {
      this.mensaje = mensaje;
      this.temporizador = setTimeout(() => this.mensaje = null, ms);
    });
  }
}
