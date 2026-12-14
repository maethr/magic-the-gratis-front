import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { concat, of } from 'rxjs';
import { toArray } from 'rxjs/operators';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { AlbumInfo, Copia } from 'src/app/core/models/copia';
import { Entrada, Origen, exacta, identificador, leerArchivo, leerTexto } from 'src/app/core/models/importar';

interface Resuelta { entrada: Entrada; carta: any | null; }

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-importar',
  templateUrl: './importar.component.html',
  styleUrls: ['./importar.component.css']
})
export class ImportarComponent implements OnInit {

  paso: 'origen' | 'revisar' | 'hecho' = 'origen';
  arrastrando = false;
  texto = '';
  origen: Origen | null = null;
  nombreArchivo = '';
  avisos: string[] = [];

  buscando = false;
  resueltas: Resuelta[] = [];

  albumes: AlbumInfo[] = [];
  destino: number | 'nuevo' = 'nuevo';
  nombreNuevo = '';
  importando = false;
  creado: AlbumInfo | null = null;

  readonly apps = ['Moxfield', 'ManaBox', 'Archidekt', 'Deckbox', 'Dragon Shield', 'Arena', 'MTGO'];

  constructor(
    private copias: CopiasService,
    private scryfall: ScryfallService,
    private aviso: AvisoService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.copias.albumes().subscribe(as => this.albumes = as);
  }

  // ---------- Leer ----------

  soltar(e: DragEvent): void {
    e.preventDefault(); this.arrastrando = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) { this.leerFichero(f); }
  }

  elegir(e: Event): void {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) { this.leerFichero(f); }
    (e.target as HTMLInputElement).value = '';
  }

  private leerFichero(f: File): void {
    if (f.size > 8 * 1024 * 1024) { this.aviso.mostrar('El archivo pasa de 8 MB.'); return; }
    this.nombreArchivo = f.name;
    this.nombreNuevo = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 60);
    f.text().then(t => {
      if (/\.csv$/i.test(f.name) || /^[^\n]*[,;][^\n]*\n/.test(t) && /name/i.test(t.split('\n')[0])) {
        const r = leerArchivo(t);
        this.origen = r.origen; this.avisos = r.avisos;
        this.resolver(r.entradas);
      } else {
        this.origen = 'Lista de texto'; this.avisos = [];
        this.resolver(leerTexto(t));
      }
    });
  }

  leerPegado(): void {
    if (!this.texto.trim()) { return; }
    const primera = this.texto.split('\n')[0];
    this.nombreArchivo = '';
    this.nombreNuevo = this.nombreNuevo || 'Importadas';
    if (/,/.test(primera) && /name/i.test(primera)) {
      const r = leerArchivo(this.texto); this.origen = r.origen; this.avisos = r.avisos; this.resolver(r.entradas);
    } else {
      this.origen = 'Lista de texto'; this.avisos = []; this.resolver(leerTexto(this.texto));
    }
  }

  private resolver(entradas: Entrada[]): void {
    if (!entradas.length) { this.aviso.mostrar(this.avisos[0] ?? 'No hemos encontrado cartas en el texto.'); return; }
    if (entradas.length > 20000) { this.aviso.mostrar('Como mucho 20 000 líneas por importación.'); return; }
    this.paso = 'revisar'; this.buscando = true; this.resueltas = [];
    this.scryfall.resolver(entradas.map(identificador)).subscribe({
      next: cartas => {
        this.resueltas = entradas.map((entrada, i) => ({ entrada, carta: cartas[i] }));
        // Si el número de coleccionista apunta a otra carta, manda el nombre: no se guarda una carta equivocada
        for (const r of this.resueltas) {
          if (r.carta && !r.entrada.scryfallId && r.entrada.numero && !this.mismoNombre(r.carta, r.entrada.nombre)) {
            r.carta = null; r.entrada.numero = undefined;
          }
        }
        // Las que fallan se reintentan por nombre y edición, y después solo por nombre
        const fallidas = this.resueltas.filter(r => !r.carta);
        if (!fallidas.length) { this.buscando = false; return; }
        const nombre = (r: Resuelta) => r.entrada.nombre.split(' // ')[0];
        this.scryfall.resolver(fallidas.map(r => r.entrada.set ? { name: nombre(r), set: r.entrada.set } : { name: nombre(r) })).subscribe(cs => {
          fallidas.forEach((r, i) => { r.carta = cs[i]; r.entrada.scryfallId = undefined; });
          const otra = fallidas.filter(r => !r.carta && r.entrada.set);
          if (!otra.length) { this.buscando = false; return; }
          this.scryfall.resolver(otra.map(r => ({ name: nombre(r) }))).subscribe(cs2 => {
            otra.forEach((r, i) => { r.carta = cs2[i]; r.entrada.set = undefined; });
            this.buscando = false;
          });
        });
      },
      error: () => { this.buscando = false; this.aviso.mostrar('No podemos consultar el catálogo de cartas ahora mismo. Inténtalo en un momento.'); }
    });
  }

  private mismoNombre(carta: any, nombre: string): boolean {
    const n = nombre.toLowerCase().trim();
    return carta.name.toLowerCase() === n || carta.name.toLowerCase().split(' // ').includes(n)
      || (carta.card_faces ?? []).some((f: any) => f.name.toLowerCase() === n) || carta.printed_name?.toLowerCase() === n;
  }

  // ---------- Revisar ----------

  get encontradas(): Resuelta[] { return this.resueltas.filter(r => r.carta); }
  get perdidas(): Resuelta[] { return this.resueltas.filter(r => !r.carta); }
  get aproximadas(): Resuelta[] { return this.encontradas.filter(r => !exacta(r.entrada)); }
  get totalCartas(): number { return this.encontradas.reduce((s, r) => s + r.entrada.cantidad, 0); }
  get valor(): number {
    return this.copias.valor(this.encontradas.map(r => ({ copia: { ...r.entrada, id: 0, albumId: 0, scryfallId: r.carta.id } as any as Copia, carta: r.carta }))).total;
  }
  get muestra(): any[] {
    const vistas = new Set<string>();
    return this.encontradas.map(r => r.carta).filter(c => !vistas.has(c.id) && vistas.add(c.id)).slice(0, 14);
  }
  imagen(c: any): string { return c.image_uris?.small ?? c.card_faces?.[0]?.image_uris?.small ?? ''; }

  quitarPerdida(r: Resuelta): void { this.resueltas = this.resueltas.filter(x => x !== r); }

  reintentar(r: Resuelta, nombre: string): void {
    if (!nombre.trim()) { return; }
    this.scryfall.resolver([{ name: nombre.trim() }]).subscribe(([c]) => {
      if (c) { r.carta = c; r.entrada.nombre = c.name; this.aviso.mostrar(`Encontrada: ${c.name}`); }
      else { this.aviso.mostrar(`Tampoco encontramos «${nombre}»`); }
    });
  }

  volver(): void { this.paso = 'origen'; this.resueltas = []; }

  // ---------- Importar ----------

  importar(): void {
    const copias: Partial<Copia>[] = this.encontradas.map(r => ({
      scryfallId: r.carta.id, nombre: r.carta.name, oracleId: r.carta.oracle_id ?? r.carta.card_faces?.[0]?.oracle_id,
      cantidad: r.entrada.cantidad, acabado: this.acabadoValido(r), estado: r.entrada.estado, idioma: r.entrada.idioma,
      zona: r.entrada.zona as any,
    }));
    if (!copias.length) { return; }
    this.importando = true;
    const destino$ = this.destino === 'nuevo'
      ? this.copias.crearAlbum({ nombre: this.nombreNuevo.trim() || 'Importadas' })
      : of(this.albumes.find(a => a.id === this.destino)!);
    destino$.subscribe(album => {
      const lotes: Partial<Copia>[][] = [];
      for (let i = 0; i < copias.length; i += 2000) { lotes.push(copias.slice(i, i + 2000)); }
      concat(...lotes.map(l => this.copias.lote(album.id, album.tipo === 'mazo' ? l : l.map(c => ({ ...c, zona: 'principal' as any }))))).pipe(toArray()).subscribe({
        next: () => { this.importando = false; this.creado = album; this.paso = 'hecho'; },
        error: () => { this.importando = false; this.aviso.mostrar('No se ha podido guardar. No se ha importado nada más.'); }
      });
    });
  }

  /** Si el archivo dice foil y esa impresión no existe en foil, se guarda como la haya. */
  private acabadoValido(r: Resuelta): any {
    const f: string[] = r.carta.finishes ?? ['nonfoil'];
    const a = r.entrada.acabado;
    if (a === 'normal') { return f.includes('nonfoil') ? 'normal' : f.includes('foil') ? 'foil' : 'etched'; }
    return f.includes(a) ? a : f.includes('foil') ? 'foil' : 'normal';
  }

  abrir(): void {
    if (this.creado) { this.router.navigate([this.creado.tipo === 'mazo' ? '/mazo' : '/album', this.creado.id]); }
  }

  otra(): void { this.paso = 'origen'; this.resueltas = []; this.texto = ''; this.creado = null; this.destino = 'nuevo'; this.nombreNuevo = ''; this.copias.albumes().subscribe(as => this.albumes = as); }
}
