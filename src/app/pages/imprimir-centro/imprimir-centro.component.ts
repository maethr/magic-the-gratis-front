import { ChangeDetectionStrategy, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { ScryfallService } from '../../core/services/scryfall/scryfall.service';
import { EnCola } from '../../core/services/local/cola.service';
import { CompartidoModule } from '../../core/compartido/compartido.module';
import { ColaService } from '../../core/services/local/cola.service';
import { MisMazosService, MiMazo } from '../../core/services/data/mis-mazos.service';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { CopiasService } from '../../core/services/data/copias.service';
import { AvisoService } from '../../core/services/local/aviso.service';
import { Router } from '@angular/router';
import { forkJoin, from, Observable, of } from 'rxjs';
import { catchError, concatMap, map, toArray } from 'rxjs/operators';
import { leerTexto, identificador } from '../../core/models/importar';

/** Imprimir: tu cola de cartas sueltas y tus mazos, todo a un clic de la hoja A4. */
@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-imprimir-centro',
  templateUrl: './imprimir-centro.component.html',
  styleUrls: ['../mazos/centro.css', './imprimir-centro.component.css']
})
export class ImprimirCentroComponent implements OnInit {
  mazos: MiMazo[] = [];
  arte = MisMazosService.arte;

  @ViewChild('edDlg') edDlg!: ElementRef<HTMLDialogElement>;
  /** Entrada de la cola cuya edición se está eligiendo, y las impresiones de esa carta. */
  eligiendo: EnCola | null = null;
  impresiones: any[] = [];
  cargandoEd = false;

  constructor(public cola: ColaService, private misMazos: MisMazosService, public usuarios: UsuarioService, private scryfall: ScryfallService,
    private copias: CopiasService, private aviso: AvisoService, private router: Router) { }

  // ---------- Pegar una lista ----------
  texto = '';
  pegando = false;
  perdidas: string[] = [];

  /** Lee una lista pegada (de Moxfield, Arena, a mano…) y manda cada carta a la hoja, sin cuenta. */
  pegar(): void {
    const entradas = leerTexto(this.texto).slice(0, 500);
    if (entradas.length === 500) { this.aviso.mostrar('Solo se leen las 500 primeras líneas.'); }
    if (!entradas.length) { this.aviso.mostrar('No hemos encontrado cartas en el texto. Escribe una por línea, como «4 Rayo».'); return; }
    this.pegando = true; this.perdidas = [];
    this.scryfall.resolver(entradas.map(identificador)).subscribe({
      next: cartas => {
        const fallan = entradas.filter((_, i) => !cartas[i]);
        const poner = (es: typeof entradas, cs: any[]) => es.forEach((e, i) => cs[i] && this.cola.anadir(cs[i], e.cantidad));
        const seguir = () => {
          if (!fallan.length) { this.listo(entradas.length, []); return; }
          this.porNombre(entradas.length, fallan);
        };
        // Si no pediste edición, la impresión normal más reciente: ni colaboraciones (Marvel, Star Trek…) ni promos
        const libres = entradas.map((e, i) => ({ e, i })).filter(({ e, i }) => cartas[i] && !e.set);
        const oracles = [...new Set(libres.map(({ i }) => cartas[i].oracle_id).filter(Boolean))].slice(0, 60);
        if (!oracles.length) { poner(entradas, cartas); seguir(); return; }
        this.clasicas(oracles).subscribe(m => {
          libres.forEach(({ i }) => { const c = m.get(cartas[i].oracle_id); if (c) { cartas[i] = c; } });
          poner(entradas, cartas); seguir();
        });
      },
      error: () => { this.pegando = false; this.aviso.mostrar('No podemos consultar el catálogo de cartas ahora mismo. Inténtalo en un momento.'); }
    });
  }

  /** Por oracle id, la impresión normal más reciente (de 15 en 15, una petición tras otra). */
  private clasicas(oracles: string[]): Observable<Map<string, any>> {
    const lotes: string[][] = [];
    for (let i = 0; i < oracles.length; i += 15) { lotes.push(oracles.slice(i, i + 15)); }
    const elegidas = new Map<string, any>();
    return from(lotes).pipe(
      concatMap(l => this.scryfall.search(`(${l.map(o => 'oracleid:' + o).join(' or ')}) -is:ub -is:promo -set:plst game:paper (st:core or st:expansion or st:masters or st:commander or st:draft_innovation)`,
        { unique: 'prints', order: 'released', dir: 'desc' } as any).pipe(catchError(() => of({ data: [] })))),
      toArray(),
      map(rs => {
        for (const r of rs as any[]) for (const c of r.data ?? []) {
          if (!elegidas.has(c.oracle_id) && c.image_status !== 'placeholder' && c.image_status !== 'missing') { elegidas.set(c.oracle_id, c); }
        }
        return elegidas;
      }));
  }

  private porNombre(leidas: number, fallan: ReturnType<typeof leerTexto>): void {
    const nombre = (e: any) => e.nombre.split(' // ')[0];
    const poner = (es: typeof fallan, cs: any[]) => es.forEach((e, i) => cs[i] && this.cola.anadir(cs[i], e.cantidad));
    // Las que fallan (edición mal escrita, nombre en español…) se buscan solo por nombre
    this.scryfall.resolver(fallan.map(e => ({ name: nombre(e) }))).subscribe({
      next: cs => { poner(fallan, cs); this.enEspanol(leidas, fallan.filter((_, i) => !cs[i])); },
      error: () => this.listo(leidas, fallan.map(nombre))
    });
  }

  /** Último intento: nombres en español («Rayo», «Contrahechizo»), de uno en uno y como mucho veinte. */
  private enEspanol(leidas: number, quedan: { nombre: string; cantidad: number }[]): void {
    const nombre = (e: { nombre: string }) => e.nombre.split(' // ')[0];
    const buscar = quedan.slice(0, 20);
    if (!buscar.length) { this.listo(leidas, quedan.map(nombre)); return; }
    forkJoin(buscar.map(e => this.scryfall.search(`!"${nombre(e).replace(/"/g, '')}" lang:es`, { unique: 'prints', order: 'released', dir: 'desc' } as any).pipe(
      map((r: any) => (r.data ?? []).find((c: any) => c.image_status !== 'placeholder' && c.image_status !== 'missing') ?? null),
      catchError(() => of(null))))).subscribe(cs => {
      buscar.forEach((e, i) => cs[i] && this.cola.anadir(cs[i], e.cantidad));
      this.listo(leidas, [...buscar.filter((_, i) => !cs[i]), ...quedan.slice(20)].map(nombre));
    });
  }

  private listo(leidas: number, perdidas: string[]): void {
    this.pegando = false; this.perdidas = perdidas;
    const bien = leidas - perdidas.length;
    if (bien) { this.texto = ''; }
    this.aviso.mostrar(bien ? `${bien} ${bien === 1 ? 'línea añadida' : 'líneas añadidas'} a la hoja` : 'No hemos reconocido ninguna carta');
  }

  // ---------- Vista previa A4 ----------
  /** Las hojas tal como saldrán: cada una con sus nueve huecos, en el orden de la lista. */
  get paginas(): ({ nombre: string; imagen: string } | null)[][] {
    const cartas = this.cola.lista.flatMap(c => Array.from({ length: c.n }, () => ({ nombre: c.nombre, imagen: c.imagen })));
    const hojas: ({ nombre: string; imagen: string } | null)[][] = [];
    for (let i = 0; i < cartas.length; i += 9) {
      const h: ({ nombre: string; imagen: string } | null)[] = cartas.slice(i, i + 9);
      while (h.length < 9) { h.push(null); }
      hojas.push(h);
    }
    return hojas;
  }
  get huecos(): number { return this.cola.total ? (9 - this.cola.total % 9) % 9 : 0; }

  // ---------- Guardar como mazo ----------
  nombreMazo = '';
  guardando = false;

  /** La hoja es tu borrador: con cuenta, se guarda como mazo de un clic. */
  guardarMazo(): void {
    if (!this.cola.total || this.guardando) { return; }
    this.guardando = true;
    const nombre = this.nombreMazo.trim().slice(0, 60) || 'Mi hoja de impresión';
    this.copias.crearAlbum({ nombre, tipo: 'mazo' }).subscribe({
      next: album => this.copias.lote(album.id, this.cola.lista.map(c => ({
        scryfallId: c.id, nombre: c.nombre, oracleId: c.oracle, cantidad: c.n, acabado: 'normal', estado: 'NM', idioma: 'en', zona: 'principal'
      } as any))).subscribe({
        next: () => { this.guardando = false; this.aviso.mostrar(`Guardado como «${nombre}»`); this.router.navigate(['/mazo', album.id]); },
        error: () => { this.guardando = false; this.aviso.mostrar('El mazo se ha creado, pero no hemos podido meter las cartas. Inténtalo otra vez desde el mazo.'); }
      }),
      error: () => { this.guardando = false; this.aviso.mostrar('No se ha podido guardar el mazo. Inténtalo en un momento.'); }
    });
  }

  ediciones(c: EnCola): void {
    this.eligiendo = c; this.impresiones = []; this.cargandoEd = true;
    this.edDlg.nativeElement.showModal();
    const q = c.oracle ? `oracleid:${c.oracle}` : `!"${c.nombre.replace(/"/g, '')}"`;
    this.scryfall.search(q, { unique: 'prints', order: 'released', include_extras: 'true' } as any).subscribe({
      next: r => { this.impresiones = (r.data ?? []).filter((x: any) => x.image_uris || x.card_faces?.[0]?.image_uris).slice(0, 120); this.cargandoEd = false; },
      error: () => this.cargandoEd = false
    });
  }

  img(x: any): string { return x.image_uris?.small ?? x.card_faces?.[0]?.image_uris?.small ?? ''; }

  /** Cambia la entrada a esta impresión. */
  usar(x: any): void { if (this.eligiendo) { this.cola.cambiarEdicion(this.eligiendo.id, x); } this.edDlg.nativeElement.close(); }
  /** Cambia solo una de las copias a esta impresión; las demás se quedan como estaban. */
  usarUna(x: any): void {
    const e = this.eligiendo; if (!e) { return; }
    this.cola.cambiar(e.id, e.n - 1); this.cola.anadir(x); this.edDlg.nativeElement.close();
  }
  /** Suma una copia de esta impresión sin tocar la que ya estaba. */
  sumar(x: any): void { this.cola.anadir(x); this.edDlg.nativeElement.close(); }

  ngOnInit(): void { this.misMazos.lista().subscribe(l => this.mazos = l.filter(m => m.cartas)); }

  hojas(n: number): number { return Math.ceil(n / 9); }

  vaciar(): void { if (confirm('¿Vaciar la hoja de impresión?')) { this.cola.vaciar(); } }
}
