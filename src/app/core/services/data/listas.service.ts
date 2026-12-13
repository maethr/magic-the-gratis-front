import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { ScryfallService } from '../scryfall/scryfall.service';
import { CopiasService } from './copias.service';
import { Copia, Zona } from '../../models/copia';
import { LineaLeida, leerListaCompleta } from '../../models/listas';

export interface ResultadoLista { anadidas: number; noEncontradas: string[]; nombre?: string; formato: string; }

/** Convierte una lista pegada en copias de un álbum o mazo. */
@Injectable({ providedIn: 'root' })
export class ListasService {

  constructor(private scryfall: ScryfallService, private copias: CopiasService) { }

  /** Resuelve las cartas en Scryfall respetando edición y número cuando vienen. */
  resolver(lineas: LineaLeida[]): Observable<{ copias: Partial<Copia>[]; noEncontradas: string[] }> {
    if (!lineas.length) { return of({ copias: [], noEncontradas: [] }); }
    const ids = lineas.map(i => i.set && i.numero ? { set: i.set, collector_number: i.numero } : i.set ? { name: i.nombre, set: i.set } : { name: i.nombre });
    return this.scryfall.porNombres(ids as any).pipe(
      switchMap(r => {
        const usadas = new Set<any>();
        const pares = lineas.map(it => {
          const nom = it.nombre.toLowerCase();
          const mismo = (d: any) => d.name.toLowerCase() === nom || d.name.toLowerCase().startsWith(nom + ' //')
            || d.card_faces?.some((f: any) => f.name.toLowerCase() === nom) || d.printed_name?.toLowerCase() === nom;
          const c = r.data.find((d: any) => !usadas.has(d) && (it.set && it.numero ? d.set === it.set && d.collector_number === it.numero && mismo(d) : mismo(d)))
            ?? r.data.find((d: any) => !usadas.has(d) && it.set && it.numero && d.set === it.set && d.collector_number === it.numero);
          if (c) { usadas.add(c); }
          return { it, c };
        });
        // Segunda pasada solo por nombre para lo que la edición no resolvió
        const sueltas = pares.filter(p => !p.c);
        const reintento = sueltas.length ? this.scryfall.porNombres(sueltas.map(p => ({ name: p.it.nombre })) as any) : of({ data: [] as any[] });
        return reintento.pipe(map((r2: any) => {
          for (const p of sueltas) {
            const nom = p.it.nombre.toLowerCase();
            p.c = r2.data.find((d: any) => d.name.toLowerCase() === nom || d.name.toLowerCase().startsWith(nom + ' //') || d.card_faces?.some((f: any) => f.name.toLowerCase() === nom));
          }
          const copias: Partial<Copia>[] = [];
          const noEncontradas: string[] = [];
          for (const { it, c } of pares) {
            if (!c) { noEncontradas.push(it.nombre); continue; }
            copias.push({ scryfallId: c.id, nombre: c.name, oracleId: c.oracle_id ?? c.card_faces?.[0]?.oracle_id, cantidad: it.cantidad, zona: it.zona as Zona, acabado: it.foil ? 'foil' : 'normal' });
          }
          return { copias, noEncontradas };
        }));
      })
    );
  }

  importar(albumId: number, texto: string): Observable<ResultadoLista> {
    const leida = leerListaCompleta(texto);
    if (!leida.lineas.length) { return throwError(() => new Error('vacia')); }
    return this.resolver(leida.lineas).pipe(
      switchMap(({ copias, noEncontradas }) => copias.length
        ? this.copias.lote(albumId, copias).pipe(map(r => ({ anadidas: r.anadidas, noEncontradas, nombre: leida.nombre, formato: leida.formato })))
        : of({ anadidas: 0, noEncontradas, nombre: leida.nombre, formato: leida.formato }))
    );
  }
}
