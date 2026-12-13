import type { SweetAlertOptions, SweetAlertResult } from 'sweetalert2';

/** Diálogo de confirmación o aviso. sweetalert2 se descarga solo la primera vez que hace falta (no va en el paquete inicial). */
export function dialogo(opciones: SweetAlertOptions): Promise<SweetAlertResult>;
export function dialogo(titulo: string, texto?: string, icono?: SweetAlertOptions['icon']): Promise<SweetAlertResult>;
export function dialogo(a: any, texto?: string, icono?: any): Promise<SweetAlertResult> {
  return import('sweetalert2').then(({ default: Swal }) => typeof a === 'string' ? Swal.fire(a, texto, icono) : Swal.fire(a));
}
