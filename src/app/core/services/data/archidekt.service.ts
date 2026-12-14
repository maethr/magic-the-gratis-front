import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { shareReplay } from 'rxjs/operators';

export interface MazoPopular {
  id: number; nombre: string; cartas: number; formato: number; imagen: string | null; vistas: number;
  actualizado: string; colores: Record<string, number>; autor: string | null; etiquetas: string[];
}
export interface CartaPopular {
  scryfallId: string; oracleId: string; nombre: string; cantidad: number; categoria: string | null;
  zona: 'principal' | 'banquillo' | 'comandante'; foil: boolean; edicion: string; numero: string; coste: number; tipos: string[];
}
export interface MazoPopularDetalle {
  id: number; nombre: string; formato: number; imagen: string | null; vistas: number; actualizado: string;
  autor: string | null; descripcion: string | null; enlace: string; cartas: CartaPopular[];
}

export interface Comandante {
  comandante: string; muestra: number; totalMazos: number; mazos: MazoPopular[];
  /** Ids de los mazos que se han leído para contar (los primeros de «mazos»). */
  leidos?: number[];
  /** «en»: ids de los mazos leídos que llevan la carta. */
  cartas: { oracleId: string; scryfallId: string; nombre: string; tipos: string[]; mazos: number; en?: number[] }[];
}

/** Formatos de Archidekt (número) y su clave en la web. */
export const FORMATOS_ARCHIDEKT: { id: number; clave: string; nombre: string }[] = [
  { id: 3, clave: 'commander', nombre: 'Commander' },
  { id: 1, clave: 'standard', nombre: 'Standard' },
  { id: 15, clave: 'pioneer', nombre: 'Pioneer' },
  { id: 2, clave: 'modern', nombre: 'Modern' },
  { id: 6, clave: 'pauper', nombre: 'Pauper' },
  { id: 4, clave: 'legacy', nombre: 'Legacy' },
  { id: 13, clave: 'brawl', nombre: 'Brawl' },
];

/** Imagen de Scryfall a partir del id, sin pedir antes la carta. */
export const imagenScryfall = (id: string, tam: 'small' | 'normal' | 'art_crop' = 'normal') =>
  `https://cards.scryfall.io/${tam}/front/${id[0]}/${id[1]}/${id}.jpg`;

/** Mazos públicos de Archidekt, a través del back (que los guarda un día). */
@Injectable({ providedIn: 'root' })
export class ArchidektService {
  private url = '/collector/publico/archidekt/mazos';
  private listas = new Map<string, Observable<{ total: number; hayMas: boolean; mazos: MazoPopular[] }>>();

  constructor(private http: HttpClient) { }

  mazos(formato = 3, orden = '-viewCount', q = '', pagina = 1) {
    const clave = [formato, orden, q, pagina].join('|');
    if (!this.listas.has(clave)) {
      const params = new HttpParams().set('formato', formato).set('orden', orden).set('q', q).set('pagina', pagina);
      this.listas.set(clave, this.http.get<any>(this.url, { params }).pipe(shareReplay(1)));
    }
    return this.listas.get(clave)!;
  }

  private comandantes = new Map<string, Observable<Comandante>>();

  /** Un comandante: sus mazos más vistos y las cartas que más se repiten en ellos. */
  comandante(nombre: string): Observable<Comandante> {
    if (!this.comandantes.has(nombre)) {
      this.comandantes.set(nombre, this.http.get<Comandante>(`${this.url.replace(/mazos$/, 'comandante')}`, { params: { nombre } }).pipe(shareReplay(1)));
    }
    return this.comandantes.get(nombre)!;
  }

  mazo(id: number | string): Observable<MazoPopularDetalle> {
    return this.http.get<MazoPopularDetalle>(`${this.url}/${id}`);
  }
}
