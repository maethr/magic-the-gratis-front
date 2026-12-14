import { Injectable } from '@angular/core';

export interface EnCola { id: string; nombre: string; imagen: string; n: number; oracle?: string; edicion?: string; }

/**
 * Cola de impresión: cartas sueltas que vas apartando desde cualquier sitio para imprimirlas juntas.
 * Vive en este navegador (no hace falta cuenta).
 */
@Injectable({ providedIn: 'root' })
export class ColaService {
  private readonly clave = 'magic.cola';
  lista: EnCola[] = this.leer();

  get total(): number { return this.lista.reduce((n, c) => n + c.n, 0); }
  /** Hojas de 9 que llenan las cartas de la cola. */
  get hojas(): number { return Math.ceil(this.total / 9); }
  cuantas(id: string): number { return this.lista.find(c => c.id === id)?.n ?? 0; }

  anadir(carta: any, n = 1): void {
    const ya = this.lista.find(c => c.id === carta.id);
    if (ya) { ya.n = Math.min(99, ya.n + n); }
    else {
      const img = carta.image_uris?.normal ?? carta.card_faces?.[0]?.image_uris?.normal ?? '';
      this.lista = [...this.lista, { id: carta.id, nombre: carta.printed_name || carta.name, imagen: img, n,
        oracle: carta.oracle_id, edicion: carta.set_name ? `${carta.set_name} · ${carta.collector_number}` : undefined }];
    }
    this.guardar();
  }

  cambiar(id: string, n: number): void {
    if (n <= 0) { this.quitar(id); return; }
    this.lista = this.lista.map(c => c.id === id ? { ...c, n: Math.min(99, n) } : c);
    this.guardar();
  }

  /** Cambia la impresión de una entrada; si la nueva ya estaba, junta las copias. */
  cambiarEdicion(id: string, carta: any): void {
    const vieja = this.lista.find(c => c.id === id);
    if (!vieja || id === carta.id) { return; }
    const n = vieja.n;
    this.lista = this.lista.filter(c => c.id !== id);
    this.anadir(carta, n);
  }

  /** Copia de la lista tal como está, para poder deshacer un vaciado. */
  foto(): EnCola[] { return this.lista.map(c => ({ ...c })); }
  restaurar(l: EnCola[]): void { this.lista = l; this.guardar(); }

  quitar(id: string): void { this.lista = this.lista.filter(c => c.id !== id); this.guardar(); }
  vaciar(): void { this.lista = []; this.guardar(); }

  private guardar(): void { localStorage.setItem(this.clave, JSON.stringify(this.lista)); }
  private leer(): EnCola[] {
    try {
      const l = JSON.parse(localStorage.getItem(this.clave) ?? '[]');
      return Array.isArray(l) ? l.filter(c => typeof c?.id === 'string' && /^[0-9a-f-]{36}$/.test(c.id) && c.n > 0) : [];
    } catch { return []; }
  }
}
