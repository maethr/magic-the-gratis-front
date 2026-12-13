import { Injectable } from '@angular/core';

const MANA: Record<string, string> = {
  W: 'var(--mana-w)', U: 'var(--mana-u)', B: 'var(--mana-b)', R: 'var(--mana-r)', G: 'var(--mana-g)',
};
// Sin carta delante: el dorado pálido de los marcos de las cartas antiguas (la plata parecía un botón desactivado)
const NEUTRO = ['#e3cf9e', '#8a7fb0', 'var(--mana-u)'];

/**
 * Tiñe la interfaz con los colores de maná del contexto (--t1, --t2, --t3).
 * Una carta monocolor lo llena todo de su color, una multicolor lo reparte
 * y una incolora vuelve al tinte neutro de plata.
 */
@Injectable({ providedIn: 'root' })
export class TinteService {

  colores: string[] = [];

  set(colores?: string[]): void {
    const validos = (colores || []).filter(c => MANA[c]);
    this.colores = validos;
    const t = validos.length ? validos.map(c => MANA[c]) : NEUTRO;
    const raiz = document.documentElement.style;
    raiz.setProperty('--t1', t[0]);
    raiz.setProperty('--t2', t[1] ?? (validos.length ? t[0] : NEUTRO[1]));
    raiz.setProperty('--t3', t[2] ?? t[1] ?? t[0]);
  }

  /** Colores de una carta de Scryfall: los suyos, o su identidad si no tiene (tierras). */
  deCarta(carta: any): string[] {
    if (!carta) { return []; }
    const propios = carta.colors ?? carta.card_faces?.[0]?.colors ?? [];
    return propios.length ? propios : (carta.color_identity ?? []);
  }

  reset(): void {
    this.set([]);
  }
}
