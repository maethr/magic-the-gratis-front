import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ArchidektService, imagenScryfall } from 'src/app/core/services/data/archidekt.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { AlbumInfo } from 'src/app/core/models/copia';

interface Linea { clave: string; nombre: string; cantidad: number; scryfallId: string; }
interface Lado { origen: string; titulo: string; lineas: Linea[]; }
interface Fila { nombre: string; a: number; b: number; scryfallId: string; }

/**
 * Compara dos listas de cartas: tus mazos o álbumes, lo que alguien comparte por enlace
 * o un mazo popular de Archidekt. Sirve para cambiar con amigos o para ver qué te falta.
 * El origen va en la dirección: ?a=album:12&b=p:abc123 (o popular:456, o «coleccion»).
 */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-comparar',
  templateUrl: './comparar.component.html',
  styleUrls: ['./comparar.component.css']
})
export class CompararComponent implements OnInit {
  propios: AlbumInfo[] = [];
  origenA = 'coleccion';
  origenB = '';
  textoB = '';
  a: Lado | null = null;
  b: Lado | null = null;
  soloA: Fila[] = [];
  ambos: Fila[] = [];
  soloB: Fila[] = [];
  cargando = false;
  error = '';
  copiado = false;

  constructor(private ruta: ActivatedRoute, private router: Router, private http: HttpClient,
    private copias: CopiasService, private archidekt: ArchidektService, public usuarios: UsuarioService) { }

  ngOnInit(): void {
    this.copias.albumes().subscribe(as => this.propios = as);
    this.ruta.queryParamMap.subscribe(q => {
      this.origenA = q.get('a') || (this.usuarios.logueado ? 'coleccion' : '');
      this.origenB = q.get('b') || '';
      if (this.origenA && this.origenB) { this.comparar(); }
    });
  }

  /** Entiende un enlace pegado: compartido (/p/xxx), mazo popular o mazo de Archidekt. */
  leerEnlace(t: string): string | null {
    const s = t.trim();
    let m = s.match(/\/p\/([A-Za-z0-9]{8,40})/) || s.match(/^([A-Za-z0-9]{12})$/);
    if (m) { return 'p:' + m[1]; }
    m = s.match(/archidekt\.com\/decks\/(\d+)/) || s.match(/mazos-populares\/(\d+)/) || s.match(/^(\d{3,9})$/);
    if (m) { return 'popular:' + m[1]; }
    return null;
  }

  usarEnlace(): void {
    const o = this.leerEnlace(this.textoB);
    if (!o) { this.error = 'No reconozco ese enlace. Pega uno compartido de Magic the Gratis o uno de un mazo de Archidekt.'; return; }
    this.error = '';
    this.ir(this.origenA, o);
  }

  ir(a: string, b: string): void {
    this.router.navigate([], { queryParams: { a: a || null, b: b || null } });
  }

  private cargar(origen: string): Observable<Lado> {
    const [tipo, id = ''] = origen.split(':');
    // Solo ids con la forma esperada: nada de rutas raras dentro de la dirección
    const valido = tipo === 'coleccion' || (tipo === 'p' ? /^[A-Za-z0-9]{8,40}$/ : /^\d{1,9}$/).test(id);
    if (!valido) { return throwError(() => new Error('origen')); }
    const clave = (c: { oracleId?: string | null; nombre?: string | null; scryfallId: string }) => c.oracleId || (c.nombre ?? '').toLowerCase() || c.scryfallId;
    if (tipo === 'coleccion') {
      return forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(map(([todas, as]) => {
        const propios = new Set(as.filter(x => x.tipo === 'album').map(x => x.id));
        return { origen, titulo: 'Tu colección', lineas: todas.filter(c => propios.has(c.albumId)).map(c => ({ clave: clave(c), nombre: c.nombre ?? '', cantidad: c.cantidad, scryfallId: c.scryfallId })) };
      }));
    }
    if (tipo === 'album') {
      return forkJoin([this.copias.album(+id), this.copias.copiasDeAlbum(+id)]).pipe(map(([al, cs]) => ({
        origen, titulo: al.nombre,
        lineas: cs.filter(c => c.zona !== 'banquillo').map(c => ({ clave: clave(c), nombre: c.nombre ?? '', cantidad: c.cantidad, scryfallId: c.scryfallId }))
      })));
    }
    if (tipo === 'p') {
      return this.http.get<any>(`/collector/publico/${id}`).pipe(map(d => ({
        origen, titulo: `${d.nombre} (de ${d.usuario})`,
        lineas: (d.copias as any[]).filter(c => c.zona !== 'banquillo').map(c => ({ clave: clave(c), nombre: c.nombre ?? '', cantidad: c.cantidad, scryfallId: c.scryfallId }))
      })));
    }
    if (tipo === 'popular') {
      return this.archidekt.mazo(id).pipe(map(d => ({
        origen, titulo: d.nombre,
        lineas: d.cartas.filter(c => c.zona !== 'banquillo').map(c => ({ clave: c.oracleId || c.nombre.toLowerCase(), nombre: c.nombre, cantidad: c.cantidad, scryfallId: c.scryfallId }))
      })));
    }
    return of({ origen, titulo: '', lineas: [] });
  }

  comparar(): void {
    this.cargando = true; this.error = '';
    forkJoin([this.cargar(this.origenA), this.cargar(this.origenB)]).pipe(
      catchError(() => { this.error = 'No se ha podido abrir una de las dos listas. ¿Es privada o el enlace está mal?'; return of(null); })
    ).subscribe(r => {
      this.cargando = false;
      if (!r) { return; }
      [this.a, this.b] = r;
      const juntar = (l: Linea[]) => {
        const m = new Map<string, { n: number; nombre: string; scryfallId: string }>();
        for (const x of l) { const e = m.get(x.clave) ?? { n: 0, nombre: x.nombre, scryfallId: x.scryfallId }; e.n += x.cantidad; m.set(x.clave, e); }
        return m;
      };
      const ma = juntar(this.a.lineas), mb = juntar(this.b.lineas);
      const filas: Fila[] = [...new Set([...ma.keys(), ...mb.keys()])].map(k => {
        const x = ma.get(k), y = mb.get(k);
        return { nombre: (x ?? y)!.nombre, a: x?.n ?? 0, b: y?.n ?? 0, scryfallId: (y ?? x)!.scryfallId };
      }).sort((p, q) => p.nombre.localeCompare(q.nombre));
      this.soloA = filas.filter(f => f.a && !f.b);
      this.ambos = filas.filter(f => f.a && f.b);
      this.soloB = filas.filter(f => !f.a && f.b);
    });
  }

  get mazosPropios(): AlbumInfo[] { return this.propios.filter(p => p.tipo === 'mazo'); }
  get listasPropias(): AlbumInfo[] { return this.propios.filter(p => p.tipo !== 'mazo'); }

  suma(fs: Fila[], lado: 'a' | 'b'): number { return fs.reduce((n, f) => n + f[lado], 0); }

  /** Las de B que no están en A, como lista para pegar al importar o para imprimir. */
  copiarFaltan(): void {
    const texto = this.soloB.map(f => `${f.b} ${f.nombre}`).join('\n');
    navigator.clipboard?.writeText(texto).then(() => { this.copiado = true; setTimeout(() => this.copiado = false, 2500); });
  }

  img(id: string): string { return imagenScryfall(id, 'small'); }
  nombreOrigen(o: string): string {
    if (o === 'coleccion') { return 'Tu colección'; }
    const [t, id] = o.split(':');
    return t === 'album' ? (this.propios.find(p => p.id === +id)?.nombre ?? 'Tu lista') : (t === 'p' ? 'Lista compartida' : 'Mazo popular');
  }
}
