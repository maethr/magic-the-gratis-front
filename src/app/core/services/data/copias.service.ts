import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, shareReplay, tap } from 'rxjs/operators';
import { AlbumInfo, Copia, precio } from '../../models/copia';
import { UsuarioService } from './usuario.service';
import { ScryfallService } from '../scryfall/scryfall.service';

/** Colección del usuario: copias, álbumes, mazos y su valor. */
@Injectable({ providedIn: 'root' })
export class CopiasService {

  private url = '/collector';
  private todas$: Observable<Copia[]> | null = null;
  private albumes$: Observable<AlbumInfo[]> | null = null;
  /** scryfallId → copias del usuario, para marcar lo que ya tiene. */
  indice = new Map<string, Copia[]>();
  /** oracleId → copias, para saber si tiene la carta en cualquier impresión. */
  indiceOracle = new Map<string, Copia[]>();

  constructor(private http: HttpClient, private usuarios: UsuarioService, private scryfall: ScryfallService) { }

  private get yo(): string { return this.usuarios.usuario.username; }

  /** Todas las copias del usuario (en caché hasta el siguiente cambio). */
  todas(): Observable<Copia[]> {
    if (!this.usuarios.logueado) { return of([]); }
    if (!this.todas$) {
      this.todas$ = this.http.get<Copia[]>(`${this.url}/user/${this.yo}/copias`).pipe(
        tap(cs => {
          this.indice.clear(); this.indiceOracle.clear();
          for (const c of cs) {
            (this.indice.get(c.scryfallId) ?? this.indice.set(c.scryfallId, []).get(c.scryfallId)!).push(c);
            if (c.oracleId) { (this.indiceOracle.get(c.oracleId) ?? this.indiceOracle.set(c.oracleId, []).get(c.oracleId)!).push(c); }
          }
        }),
        shareReplay(1)
      );
    }
    return this.todas$;
  }

  albumes(): Observable<AlbumInfo[]> {
    if (!this.usuarios.logueado) { return of([]); }
    if (!this.albumes$) {
      this.albumes$ = this.http.get<AlbumInfo[]>(`${this.url}/user/${this.yo}/albums/all`).pipe(shareReplay(1));
    }
    return this.albumes$;
  }

  invalidar(): void {
    this.todas$ = null;
    this.albumes$ = null;
  }

  /** Cuántas copias tiene de esta impresión (solo en álbumes, no en mazos). */
  cuantas(scryfallId: string, albumes?: AlbumInfo[]): number {
    const mazos = new Set((albumes ?? []).filter(a => a.tipo !== 'album').map(a => a.id));
    return (this.indice.get(scryfallId) ?? []).filter(c => !mazos.has(c.albumId)).reduce((n, c) => n + c.cantidad, 0);
  }

  /** Cuántas copias tiene de una carta en cualquier impresión (solo en álbumes, no en mazos). */
  cuantasDeOracle(oracleId: string, albumes?: AlbumInfo[]): number {
    const mazos = new Set((albumes ?? []).filter(a => a.tipo !== 'album').map(a => a.id));
    return (this.indiceOracle.get(oracleId) ?? []).filter(c => !mazos.has(c.albumId)).reduce((n, c) => n + c.cantidad, 0);
  }

  copiasDeAlbum(id: number): Observable<Copia[]> {
    return this.http.get<Copia[]>(`${this.url}/album/${id}/copias`);
  }

  album(id: number): Observable<AlbumInfo> {
    return this.http.get<AlbumInfo>(`${this.url}/album/${id}`);
  }

  anadir(albumId: number, carta: any, extra: Partial<Copia> = {}): Observable<Copia> {
    return this.http.post<Copia>(`${this.url}/album/${albumId}/copias`, {
      scryfallId: carta.id, nombre: carta.name, oracleId: carta.oracle_id ?? carta.card_faces?.[0]?.oracle_id, ...extra
    }).pipe(tap(() => this.invalidar()));
  }

  lote(albumId: number, copias: Partial<Copia>[]): Observable<{ anadidas: number }> {
    return this.http.post<{ anadidas: number }>(`${this.url}/album/${albumId}/copias/lote`, { copias }).pipe(tap(() => this.invalidar()));
  }

  editar(id: number, cambios: Partial<Copia> & { album?: number; mover?: number }): Observable<any> {
    return this.http.patch(`${this.url}/carta/${id}`, cambios).pipe(tap(() => this.invalidar()));
  }

  crearAlbum(datos: { nombre: string; tipo?: string; formato?: string; descripcion?: string }): Observable<AlbumInfo> {
    return this.http.post<AlbumInfo>(`${this.url}/albums`, datos).pipe(tap(() => this.invalidar()));
  }

  editarAlbum(id: number, cambios: Partial<AlbumInfo>): Observable<AlbumInfo> {
    return this.http.patch<AlbumInfo>(`${this.url}/album/${id}`, cambios).pipe(tap(() => this.invalidar()));
  }

  borrarAlbum(id: number): Observable<any> {
    return this.http.delete(`${this.url}/album/${id}`).pipe(tap(() => this.invalidar()));
  }

  /** Une cada copia con su carta de Scryfall. */
  conCartas(copias: Copia[]): Observable<{ copia: Copia; carta: any }[]> {
    return this.scryfall.coleccion(copias.map(c => c.scryfallId)).pipe(
      map(m => copias.filter(c => m.has(c.scryfallId)).map(copia => ({ copia, carta: m.get(copia.scryfallId) })))
    );
  }

  /** Valor en euros y cuántas copias no tienen precio. */
  valor(lineas: { copia: Copia; carta: any }[]): { total: number; sinPrecio: number } {
    let total = 0, sinPrecio = 0;
    for (const { copia, carta } of lineas) {
      const p = precio(carta, copia.acabado);
      if (p == null) { sinPrecio += copia.cantidad; } else { total += p * copia.cantidad; }
    }
    return { total, sinPrecio };
  }
}
