import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { CambioPrecio, PreciosService, PuntoValor, linea } from 'src/app/core/services/data/precios.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { AlbumInfo, Copia, precio } from 'src/app/core/models/copia';

interface Movida { carta: any; cambio: CambioPrecio; pct: number; }
interface MazoCerca { album: AlbumInfo; total: number; faltan: number; portada?: string; }

/** Lo tuyo en Explorar: cuánto vale lo que tienes, qué se mueve y qué mazo tienes casi listo. */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-tu-mesa',
  templateUrl: './tu-mesa.component.html',
  styleUrls: ['./tu-mesa.component.css']
})
export class TuMesaComponent implements OnInit {
  listo = false;
  numCartas = 0;
  valor = 0;
  historia: PuntoValor[] = [];
  puntos = '';
  variacion: number | null = null;
  desdeVariacion = '';
  movidas: Movida[] = [];
  primerDia: string | null = null;
  mazo: MazoCerca | null = null;
  mazosCompletos = 0;

  constructor(private copias: CopiasService, private precios: PreciosService, private scryfall: ScryfallService) { }

  ngOnInit(): void {
    forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(
      switchMap(([todas, albumes]) => {
        const propios = new Set(albumes.filter(a => a.tipo === 'album').map(a => a.id));
        const mias = todas.filter(c => propios.has(c.albumId));
        this.numCartas = mias.reduce((n, c) => n + c.cantidad, 0);
        this.mazoCercano(todas, mias, albumes);
        return forkJoin([
          mias.length ? this.copias.conCartas(mias) : of([]),
          this.precios.historia(90),
          this.precios.cambios(7),
        ]);
      }),
      switchMap(([lineas, historia, cambios]) => {
        this.valor = this.copias.valor(lineas).total;
        this.historia = historia;
        this.primerDia = historia[0]?.fecha ?? null;
        this.puntos = linea(historia.map(h => h.valor));
        // Variación: último día frente al de hace una semana (o el más antiguo que haya)
        if (historia.length >= 2) {
          const ultimo = historia[historia.length - 1];
          const hace = new Date(ultimo.fecha); hace.setDate(hace.getDate() - 7);
          const base = historia.find(h => new Date(h.fecha) >= hace) ?? historia[0];
          if (base !== ultimo && base.valor > 0) { this.variacion = (ultimo.valor - base.valor) / base.valor; this.desdeVariacion = base.fecha; }
        }
        const cartas = new Map(lineas.map(l => [l.carta.id, l.carta]));
        const conPct = cambios.filter(c => c.antes > 0).map(c => ({ cambio: c, pct: (c.ahora - c.antes) / c.antes }))
          .filter(m => Math.abs(m.pct) >= 0.05 && Math.abs(m.cambio.ahora - m.cambio.antes) >= 0.1)
          .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 4);
        const faltanCartas = conPct.filter(m => !cartas.has(m.cambio.scryfallId)).map(m => m.cambio.scryfallId);
        return (faltanCartas.length ? this.scryfall.coleccion(faltanCartas) : of(new Map<string, any>())).pipe(
          map(extra => conPct.map(m => ({ carta: cartas.get(m.cambio.scryfallId) ?? extra.get(m.cambio.scryfallId), cambio: m.cambio, pct: m.pct })).filter(m => m.carta)));
      })
    ).subscribe({
      next: movidas => { this.movidas = movidas; this.listo = true; },
      error: () => this.listo = true
    });
  }

  /** El mazo al que menos cartas le faltan con lo que tienes en tus álbumes. */
  private mazoCercano(todas: Copia[], mias: Copia[], albumes: AlbumInfo[]): void {
    const clave = (c: Copia) => c.oracleId || c.nombre || c.scryfallId;
    const tengo = new Map<string, number>();
    for (const c of mias) { tengo.set(clave(c), (tengo.get(clave(c)) ?? 0) + c.cantidad); }
    const candidatos: MazoCerca[] = [];
    for (const a of albumes.filter(x => x.tipo === 'mazo')) {
      const necesito = new Map<string, number>();
      let portada: string | undefined;
      for (const c of todas.filter(x => x.albumId === a.id)) {
        necesito.set(clave(c), (necesito.get(clave(c)) ?? 0) + c.cantidad);
        if (c.zona === 'comandante' && !portada) { portada = c.scryfallId; }
      }
      if (!necesito.size) { continue; }
      let total = 0, faltan = 0;
      necesito.forEach((n, k) => { total += n; faltan += Math.max(0, n - (tengo.get(k) ?? 0)); });
      candidatos.push({ album: a, total, faltan, portada: a.portada || portada || todas.find(x => x.albumId === a.id)?.scryfallId });
    }
    this.mazosCompletos = candidatos.filter(m => m.faltan === 0).length;
    this.mazo = candidatos.filter(m => m.faltan > 0).sort((a, b) => a.faltan / a.total - b.faltan / b.total)[0] ?? null;
  }

  get progresoMazo(): number { return this.mazo ? 1 - this.mazo.faltan / this.mazo.total : 0; }

  arte(id?: string): string | null {
    return id ? `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg` : null;
  }

  precioDe(m: Movida): number | null { return precio(m.carta, m.cambio.acabado as any) ?? m.cambio.ahora; }
}
