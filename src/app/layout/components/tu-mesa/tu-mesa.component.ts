import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { CambioPrecio, PreciosService, PuntoValor, linea } from 'src/app/core/services/data/precios.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { AlbumInfo, Copia, precio } from 'src/app/core/models/copia';

interface Movida { carta: any; cambio: CambioPrecio; pct: number; }
interface MiMazo { album: AlbumInfo; cartas: number; portada?: string; }

/** Lo tuyo en Explorar: tu mazo listo para imprimir y probar, cómo empezar otro y, en pequeño, lo que vale tu colección. */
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
  /** Tu mazo de ahora (el último que abriste) y los demás. */
  principal: MiMazo | null = null;
  otros: MiMazo[] = [];

  constructor(private copias: CopiasService, private precios: PreciosService, private scryfall: ScryfallService) { }

  ngOnInit(): void {
    forkJoin([this.copias.todas(), this.copias.albumes()]).pipe(
      switchMap(([todas, albumes]) => {
        const propios = new Set(albumes.filter(a => a.tipo === 'album').map(a => a.id));
        const mias = todas.filter(c => propios.has(c.albumId));
        this.numCartas = mias.reduce((n, c) => n + c.cantidad, 0);
        this.misMazos(todas, albumes);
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

  private misMazos(todas: Copia[], albumes: AlbumInfo[]): void {
    const ultimo = +(localStorage.getItem('magic.ultimoMazo') ?? 0);
    const mazos: MiMazo[] = albumes.filter(a => a.tipo === 'mazo').map(a => {
      const cs = todas.filter(c => c.albumId === a.id);
      return { album: a, cartas: cs.reduce((n, c) => n + c.cantidad, 0),
        portada: a.portada || cs.find(c => c.zona === 'comandante')?.scryfallId || cs[0]?.scryfallId };
    }).filter(m => m.cartas).sort((a, b) => (b.album.id === ultimo ? 1 : 0) - (a.album.id === ultimo ? 1 : 0) || b.cartas - a.cartas);
    this.principal = mazos[0] ?? null;
    this.otros = mazos.slice(1, 4);
  }


  arte(id?: string): string | null {
    return id ? `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg` : null;
  }

  precioDe(m: Movida): number | null { return precio(m.carta, m.cambio.acabado as any) ?? m.cambio.ahora; }
}
