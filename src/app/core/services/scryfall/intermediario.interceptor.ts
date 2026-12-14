import { HttpInterceptorFn } from '@angular/common/http';
import { catchError } from 'rxjs/operators';
import { throwError } from 'rxjs';

const API = 'https://api.scryfall.com/';
const PROPIO = '/collector/publico/scryfall/';
/** Las mismas rutas que admite el back: solo lectura. */
const RUTAS = /^(cards\/(search|autocomplete|named|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/rulings)?)|sets(\/[a-z0-9]{2,8})?|catalog\/[a-z-]{3,40}|symbology)$/;

/**
 * Las peticiones a Scryfall pasan por nuestro servidor, que las guarda y respeta sus límites.
 * Si nuestro servidor no puede (caído o saturado), se pide directo a Scryfall como antes.
 */
export const scryfallInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API)) { return next(req); }
  const resto = req.url.slice(API.length);
  const ruta = resto.split('?')[0];
  const admitida = req.method === 'GET' ? RUTAS.test(ruta) : (req.method === 'POST' && ruta === 'cards/collection');
  if (!admitida) { return next(req); }
  return next(req.clone({ url: PROPIO + resto })).pipe(
    catchError(e => [0, 429, 500, 502, 503, 504].includes(e?.status) ? next(req) : throwError(() => e))
  );
};
