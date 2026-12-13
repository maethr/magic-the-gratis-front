import { Injectable } from '@angular/core';

export interface AccionAviso { texto: string; hacer: () => void; }

/** Avisos breves que confirman una acción («Guardada en Rojos»), con un botón opcional como «Deshacer». */
@Injectable({ providedIn: 'root' })
export class AvisoService {

  mensaje: string | null = null;
  accion: AccionAviso | null = null;
  private temporizador: any;

  mostrar(mensaje: string, ms = 3200, accion: AccionAviso | null = null): void {
    clearTimeout(this.temporizador);
    this.mensaje = null; this.accion = null;
    setTimeout(() => {
      this.mensaje = mensaje; this.accion = accion;
      // Con un botón se deja más tiempo para pulsarlo
      this.temporizador = setTimeout(() => { this.mensaje = null; this.accion = null; }, accion ? Math.max(ms, 7000) : ms);
    });
  }

  /** Aviso con «Deshacer». */
  conDeshacer(mensaje: string, deshacer: () => void): void {
    this.mostrar(mensaje, 7000, { texto: 'Deshacer', hacer: deshacer });
  }

  pulsar(): void {
    const a = this.accion;
    clearTimeout(this.temporizador);
    this.mensaje = null; this.accion = null;
    a?.hacer();
  }
}
