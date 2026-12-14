import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { Copia, precio } from 'src/app/core/models/copia';
import { esBasica } from 'src/app/core/models/validador';

interface Edicion { code: string; nombre: string; icono: string; tengo: number; total: number; fecha: string; }

/** La colección en cifras: ediciones completadas, lo más valioso y lo que sobra para cambiar. */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-progreso',
  templateUrl: './progreso.component.html',
  styleUrls: ['./progreso.component.css']
})
export class ProgresoComponent implements OnInit {

  cargando = true;
  cartas = 0;
  distintas = 0;
  valor = 0;
  ediciones: Edicion[] = [];
  verTodas = false;
  valiosas: { carta: any; copia: Copia; precio: number }[] = [];
  sobrantes: { carta: any; sobran: number; tienes: number }[] = [];
  colores: { c: string; n: number }[] = [];

  constructor(private copias: CopiasService, private scryfall: ScryfallService) { }

  ngOnInit(): void {
    this.copias.albumes().subscribe(as => {
      const coleccion = new Set(as.filter(a => a.tipo === 'album').map(a => a.id));
      this.copias.todas().subscribe(cs => {
        const mias = cs.filter(c => coleccion.has(c.albumId));
        this.copias.conCartas(mias).subscribe(ls => {
          this.scryfall.ediciones().subscribe(sets => { this.calcular(ls, sets); this.cargando = false; });
        });
      });
    });
  }

  private calcular(ls: { copia: Copia; carta: any }[], sets: Map<string, any>): void {
    this.cartas = ls.reduce((s, l) => s + l.copia.cantidad, 0);
    this.distintas = new Set(ls.map(l => l.carta.oracle_id ?? l.carta.name)).size;
    this.valor = this.copias.valor(ls).total;

    // Ediciones: números de coleccionista distintos frente al tamaño impreso de la edición
    const porSet = new Map<string, Set<string>>();
    for (const { carta } of ls) {
      const s = porSet.get(carta.set) ?? new Set<string>();
      if (!/[★†]|^\D/.test(carta.collector_number)) { s.add(carta.collector_number); }
      porSet.set(carta.set, s);
    }
    this.ediciones = [...porSet].map(([code, nums]) => {
      const e = sets.get(code);
      const total = e?.printed_size ?? e?.card_count ?? 0;
      return { code, nombre: e?.name ?? code.toUpperCase(), icono: e?.icon_svg_uri ?? '', tengo: Math.min(nums.size, total || nums.size), total, fecha: e?.released_at ?? '' };
    }).filter(e => e.total > 0 && e.tengo > 0)
      .sort((a, b) => b.tengo / b.total - a.tengo / a.total || b.tengo - a.tengo);

    // Lo más valioso, por copia
    this.valiosas = ls.map(l => ({ ...l, precio: precio(l.carta, l.copia.acabado) ?? 0 }))
      .filter(v => v.precio > 0).sort((a, b) => b.precio - a.precio).slice(0, 8);

    // Sobrantes: lo que pasa de un juego de cuatro, sin contar tierras básicas
    const porNombre = new Map<string, { carta: any; tienes: number }>();
    for (const { copia, carta } of ls) {
      if (esBasica(carta)) { continue; }
      const e = porNombre.get(carta.name) ?? { carta, tienes: 0 };
      e.tienes += copia.cantidad; porNombre.set(carta.name, e);
    }
    this.sobrantes = [...porNombre.values()].filter(e => e.tienes > 4).map(e => ({ ...e, sobran: e.tienes - 4 }))
      .sort((a, b) => b.sobran - a.sobran);

    const cuenta: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0, M: 0, C: 0 };
    for (const { copia, carta } of ls) {
      const cols: string[] = carta.colors ?? carta.card_faces?.[0]?.colors ?? [];
      cuenta[cols.length > 1 ? 'M' : cols[0] ?? 'C'] += copia.cantidad;
    }
    this.colores = Object.entries(cuenta).filter(([, n]) => n).map(([c, n]) => ({ c, n }));
  }

  get edicionesVisibles(): Edicion[] { return this.verTodas ? this.ediciones : this.ediciones.slice(0, 12); }
  porcentaje(e: Edicion): number { return Math.round(e.tengo / e.total * 100); }
  get coloresTotal(): number { return this.colores.reduce((s, c) => s + c.n, 0) || 1; }
  imagen(c: any): string { return c.image_uris?.normal ?? c.card_faces?.[0]?.image_uris?.normal ?? ''; }
  nombreColor(c: string): string { return ({ W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde', M: 'Multicolor', C: 'Incoloro' } as any)[c]; }
}
