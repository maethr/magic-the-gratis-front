import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';
import { UsuarioService } from './usuario.service';

export interface PuntoValor { fecha: string; valor: number; }
export interface CambioPrecio { scryfallId: string; acabado: string; antes: number; ahora: number; desde: string; }
export interface PrecioGuardado { fecha: string; eur: number | null; eurFoil: number | null; eurEtched: number | null; }

/** Precios que el servidor guarda cada mañana: historia de la colección y de cada carta. */
@Injectable({ providedIn: 'root' })
export class PreciosService {
  private historia$: Observable<PuntoValor[]> | null = null;

  constructor(private http: HttpClient, private usuarios: UsuarioService) { }

  private get yo(): string { return this.usuarios.usuario.username; }

  historia(dias = 90): Observable<PuntoValor[]> {
    if (!this.usuarios.logueado) { return of([]); }
    this.historia$ ??= this.http.get<PuntoValor[]>(`/collector/user/${this.yo}/precios/historia`, { params: { dias } })
      .pipe(catchError(() => of([])), shareReplay(1));
    return this.historia$;
  }

  cambios(dias = 7): Observable<CambioPrecio[]> {
    if (!this.usuarios.logueado) { return of([]); }
    return this.http.get<CambioPrecio[]>(`/collector/user/${this.yo}/precios/cambios`, { params: { dias } }).pipe(catchError(() => of([])));
  }

  deCarta(scryfallId: string): Observable<PrecioGuardado[]> {
    if (!this.usuarios.logueado) { return of([]); }
    return this.http.get<PrecioGuardado[]>(`/collector/precios/${scryfallId}`).pipe(catchError(() => of([])));
  }
}

/** Puntos de una línea SVG (ancho × alto) para una serie de valores. */
export function linea(valores: number[], ancho = 240, alto = 56, margen = 4): string {
  if (valores.length < 2) { return ''; }
  const min = Math.min(...valores), max = Math.max(...valores), rango = max - min || 1;
  return valores.map((v, i) => `${(i / (valores.length - 1) * ancho).toFixed(1)},${(margen + (1 - (v - min) / rango) * (alto - 2 * margen)).toFixed(1)}`).join(' ');
}
