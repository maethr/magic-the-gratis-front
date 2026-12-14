import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { CopiasService } from './copias.service';
import { AlbumInfo } from '../../models/copia';

export interface MiMazo { album: AlbumInfo; cartas: number; portada?: string; }

/** Tus mazos con su número de cartas y una carta de portada (la elegida, el comandante o la primera). */
@Injectable({ providedIn: 'root' })
export class MisMazosService {
  constructor(private copias: CopiasService) { }

  lista(): Observable<MiMazo[]> {
    return forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(
      map(([todas, albumes]) => {
        const ultimo = +(localStorage.getItem('magic.ultimoMazo') ?? 0);
        return albumes.filter(a => a.tipo === 'mazo').map(a => {
          const cs = todas.filter(c => c.albumId === a.id);
          return { album: a, cartas: cs.reduce((n, c) => n + c.cantidad, 0),
            portada: a.portada || cs.find(c => c.zona === 'comandante')?.scryfallId || cs[0]?.scryfallId };
        }).sort((x, y) => (y.album.id === ultimo ? 1 : 0) - (x.album.id === ultimo ? 1 : 0) || y.cartas - x.cartas);
      }),
      catchError(() => of([]))
    );
  }

  static arte(id?: string): string | null {
    return id && /^[0-9a-f-]{36}$/.test(id) ? `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg` : null;
  }
}
