import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, concatMap, delay, map, shareReplay, tap, toArray } from 'rxjs/operators';
import { from } from 'rxjs';
import { Carta } from 'src/app/core/models/carta';
import { SearchParams } from './search-params';

@Injectable({
  providedIn: 'root'
})
export class ScryfallService {

  private url: string = "https://api.scryfall.com/";
  constructor(
    private http: HttpClient
  ) { }

  public search(search_text: string, search_params?: SearchParams): Observable<any> {
    let url = this.url + "cards/search?q=" + encodeURIComponent(search_text);
    if (search_params) {
      url += "&" + this.serialize(search_params);
    }
    return this.http.get(url) as Observable<any>;
  }

  private serialize(obj: any): string {
    let str = [];
    for (let p in obj) {
      if (obj.hasOwnProperty(p)) {
        str.push(encodeURIComponent(p) + "=" + encodeURIComponent(obj[p]));
      }
    }
    return str.join("&");
  }

  /** Cartas ya pedidas en esta sesión, por id de Scryfall. */
  private cache = new Map<string, any>();

  public getCard(id: string): Observable<any> {
    const c = this.cache.get(id);
    if (c) { return of(c); }
    return this.http.get(this.url + 'cards/' + id).pipe(tap(r => this.cache.set(id, r)));
  }

  /**
   * Muchas cartas de golpe: /cards/collection admite 75 por petición.
   * Devuelve un mapa id → carta; las que no existan no aparecen.
   */
  public coleccion(ids: string[]): Observable<Map<string, any>> {
    const faltan = [...new Set(ids)].filter(id => id && !this.cache.has(id));
    const lotes: string[][] = [];
    for (let i = 0; i < faltan.length; i += 75) { lotes.push(faltan.slice(i, i + 75)); }
    const peticiones = lotes.map(l => this.http.post<any>(this.url + 'cards/collection',
      { identifiers: l.map(id => ({ id })) }).pipe(tap(r => (r.data as any[]).forEach(c => this.cache.set(c.id, c)))));
    const resultado = () => new Map(ids.filter(id => this.cache.has(id)).map(id => [id, this.cache.get(id)]));
    return (peticiones.length ? forkJoin(peticiones) : of([])).pipe(map(resultado));
  }

  /**
   * Resuelve identificadores en el mismo orden: carta o null si Scryfall no la encuentra.
   * Scryfall devuelve las encontradas en orden y aparte las que no; se emparejan recorriendo ambas.
   */
  public resolver(ids: any[]): Observable<(any | null)[]> {
    const lotes: any[][] = [];
    for (let i = 0; i < ids.length; i += 75) { lotes.push(ids.slice(i, i + 75)); }
    if (!lotes.length) { return of([]); }
    const igual = (a: any, b: any) => Object.keys(a).every(k => String(a[k]).toLowerCase() === String(b[k] ?? '').toLowerCase());
    return forkJoin(lotes.map(l => this.http.post<any>(this.url + 'cards/collection', { identifiers: l }).pipe(map(r => {
      const datos = [...r.data]; const fuera = [...(r.not_found ?? [])];
      return l.map(id => {
        const i = fuera.findIndex(f => igual(f, id));
        if (i >= 0) { fuera.splice(i, 1); return null; }
        const c = datos.shift() ?? null;
        if (c) { this.cache.set(c.id, c); }
        return c;
      });
    })))).pipe(map(rs => rs.flat()));
  }

  private gc$?: Observable<Set<string>>;

  /** La lista oficial de Game Changers de Commander (Scryfall: is:gamechanger). */
  public gameChangers(): Observable<Set<string>> {
    if (!this.gc$) {
      this.gc$ = this.search('is:gamechanger', { unique: 'cards' } as any).pipe(
        map((r: any) => new Set<string>((r.data as any[]).map(c => c.name))),
        // Si falla no se guarda: sin la lista no se puede estimar el nivel (mejor no enseñarlo que decir «casual»)
        catchError(e => { this.gc$ = undefined; throw e; }),
        shareReplay(1));
    }
    return this.gc$;
  }

  /** Impresión en español de cada carta, por oracle id (null si no se imprimió en español). */
  private espanol = new Map<string, any | null>();

  /**
   * La impresión en español de muchas cartas con pocas peticiones: se buscan de 15 en 15
   * («lang:es (oracleid:… or …)»), una tras otra y con una pausa corta, como pide Scryfall.
   */
  public enEspanol(oracleIds: string[]): Observable<Map<string, any>> {
    const faltan = [...new Set(oracleIds.filter(o => o && /^[0-9a-f-]{36}$/.test(o) && !this.espanol.has(o)))];
    const lotes: string[][] = [];
    for (let i = 0; i < faltan.length; i += 15) { lotes.push(faltan.slice(i, i + 15)); }
    const resultado = () => new Map(oracleIds.filter(o => this.espanol.get(o)).map(o => [o, this.espanol.get(o)]));
    if (!lotes.length) { return of(resultado()); }
    return from(lotes).pipe(
      concatMap((l, i) => this.search(`lang:es -is:ub (${l.map(o => 'oracleid:' + o).join(' or ')})`, { unique: 'prints', order: 'released', dir: 'desc' } as any).pipe(
        delay(i ? 110 : 0),
        catchError(() => of({ data: [] })),
        tap((r: any) => {
          l.forEach(o => this.espanol.set(o, null));
          // De cada carta, la mejor impresión en español: nunca una imagen de relleno,
          // y mejor una edición normal que una colaboración (Universes Beyond, Secret Lair)
          const nota = (c: any) => (c.image_status === 'placeholder' || c.image_status === 'missing') ? -1
            : (c.image_status === 'highres_scan' ? 2 : 1) + (c.security_stamp === 'triangle' || c.set === 'sld' || c.promo ? 0 : 3);
          for (const c of r.data ?? []) {
            if (!c.oracle_id || nota(c) < 0) { continue; }
            const actual = this.espanol.get(c.oracle_id);
            if (!actual || nota(c) > nota(actual)) { this.espanol.set(c.oracle_id, c); }
          }
        }))),
      toArray(),
      map(resultado)
    );
  }

  /** Busca por nombre exacto o aproximado (para importar listas). */
  public porNombres(nombres: { name: string; set?: string; collector_number?: string }[]): Observable<{ data: any[]; not_found: any[] }> {
    const lotes: any[][] = [];
    for (let i = 0; i < nombres.length; i += 75) { lotes.push(nombres.slice(i, i + 75)); }
    if (!lotes.length) { return of({ data: [], not_found: [] }); }
    return forkJoin(lotes.map(l => this.http.post<any>(this.url + 'cards/collection', { identifiers: l }))).pipe(
      map(rs => ({ data: rs.flatMap(r => r.data), not_found: rs.flatMap(r => r.not_found ?? []) })),
      tap(r => r.data.forEach(c => this.cache.set(c.id, c)))
    );
  }

  public searchAutocomplete(name: string): Observable<any> {
    let url = this.url + "cards/autocomplete?q=" + name;
    const params = {
      pretty: "true",
      include_extras: "false",
    }
    url += "&" + this.serialize(params);
    return this.http.get(url);
  }

  private sets$: Observable<Map<string, any>> | null = null;

  /** Todas las ediciones por código, pedidas una vez por sesión. */
  public ediciones(): Observable<Map<string, any>> {
    if (!this.sets$) {
      this.sets$ = this.http.get<any>(this.url + 'sets').pipe(map(r => new Map((r.data as any[]).map(e => [e.code, e]))), shareReplay(1));
    }
    return this.sets$;
  }

  private catalogos = new Map<string, Observable<string[]>>();

  /** Catálogos de Scryfall (tipos de criatura, habilidades, artistas…), pedidos una vez. */
  public catalogo(nombre: string): Observable<string[]> {
    if (!this.catalogos.has(nombre)) {
      this.catalogos.set(nombre, this.http.get<any>(this.url + 'catalog/' + nombre).pipe(map(r => r.data as string[]), shareReplay(1)));
    }
    return this.catalogos.get(nombre)!;
  }

  /** Solo el total de una búsqueda, para el contador en vivo; 0 si no hay resultados. */
  public contar(q: string): Observable<number> {
    return this.http.get<any>(this.url + 'cards/search?q=' + encodeURIComponent(q)).pipe(map(r => r.total_cards ?? 0));
  }

  public getSymbols(): Observable<any> {
    let url = this.url + "symbology";
    return this.http.get(url);
  }
}
