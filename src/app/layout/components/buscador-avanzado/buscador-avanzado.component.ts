import { Component, ChangeDetectionStrategy, ElementRef, EventEmitter, Output, ViewChild, OnInit } from '@angular/core';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import {
  Filtro, aConsulta, aFiltro, filtroVacio, TIPOS_PRINCIPALES, SUPERTIPOS, COLORES, RAREZAS, FORMATOS_BUSQUEDA,
  HABILIDADES, DETALLES, ORDENES, tipoEnEspanol, ModoColor, Op
} from 'src/app/core/models/consulta';

/**
 * El «megabuscador»: toda la potencia de Scryfall sin aprender su sintaxis.
 * Construye la consulta mientras eliges y cuenta los resultados en vivo.
 */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-buscador-avanzado',
  templateUrl: './buscador-avanzado.component.html',
  styleUrls: ['./buscador-avanzado.component.css']
})
export class BuscadorAvanzadoComponent implements OnInit {

  @ViewChild('panel') panel!: ElementRef<HTMLDialogElement>;
  @Output() aplicar = new EventEmitter<string>();

  f: Filtro = filtroVacio();
  consulta = '';
  total: number | null = null;
  contando = false;
  private cambios = new Subject<string>();

  // Vocabulario para la plantilla
  readonly principales = TIPOS_PRINCIPALES;
  readonly supertipos = SUPERTIPOS;
  readonly colores = COLORES;
  readonly rarezas = RAREZAS;
  readonly formatos = FORMATOS_BUSQUEDA;
  readonly habilidades = HABILIDADES;
  readonly detalles = DETALLES;
  readonly ordenes = ORDENES;
  readonly costes = [0, 1, 2, 3, 4, 5, 6, 7];
  readonly modos: { v: ModoColor; es: string; ayuda: string }[] = [
    { v: 'incluye', es: 'Incluye', ayuda: 'Tiene estos colores y quizá otros' },
    { v: 'exacto', es: 'Exactamente', ayuda: 'Solo estos colores, todos' },
    { v: 'como-mucho', es: 'Como mucho', ayuda: 'Ningún color fuera de estos' },
    { v: 'identidad', es: 'Para mi comandante', ayuda: 'Cabe en esta identidad de color' },
  ];
  readonly ops: { v: Op; es: string }[] = [{ v: '<=', es: '≤' }, { v: '=', es: '=' }, { v: '>=', es: '≥' }];

  // Autocompletado de subtipos y ediciones
  subtipos: string[] = [];
  buscaSubtipo = '';
  ediciones: { code: string; name: string; year: string; icono: string }[] = [];
  buscaEdicion = '';
  verTodasHabilidades = false;

  constructor(private scryfall: ScryfallService) { }

  ngOnInit(): void {
    this.cambios.pipe(
      debounceTime(380),
      switchMap(q => {
        if (!q.trim()) { this.contando = false; return of(null); }
        this.contando = true;
        return this.scryfall.contar(q).pipe(catchError(() => of(0)));
      })
    ).subscribe(n => { this.total = n; this.contando = false; });
  }

  /** Abre el panel con la consulta actual ya leída como formulario. */
  abrir(q = ''): void {
    this.f = aFiltro(q);
    this.actualizar();
    this.panel.nativeElement.showModal();
    if (!this.subtipos.length) {
      forkJoin(['creature-types', 'land-types', 'artifact-types', 'enchantment-types', 'spell-types', 'planeswalker-types', 'battle-types']
        .map(c => this.scryfall.catalogo(c).pipe(catchError(() => of([] as string[])))))
        .subscribe(ls => this.subtipos = [...new Set(ls.flat())].sort());
    }
    if (!this.ediciones.length) {
      this.scryfall.ediciones().subscribe(m => {
        this.ediciones = [...m.values()].filter(e => !e.digital && e.card_count > 0 && ['expansion', 'core', 'masters', 'draft_innovation', 'commander', 'funny', 'starter', 'from_the_vault', 'spellbook', 'premium_deck', 'duel_deck', 'box', 'arsenal', 'eternal'].includes(e.set_type))
          .sort((a, b) => (b.released_at ?? '').localeCompare(a.released_at ?? ''))
          .map(e => ({ code: e.code, name: e.name, year: (e.released_at ?? '').slice(0, 4), icono: e.icon_svg_uri }));
      });
    }
  }

  cerrar(): void { this.panel.nativeElement.close(); }

  actualizar(): void {
    this.consulta = aConsulta(this.f);
    this.total = null;
    this.cambios.next(this.consulta);
  }

  limpiar(): void { this.f = filtroVacio(); this.actualizar(); }

  enviar(): void {
    if (!this.consulta.trim()) { return; }
    this.aplicar.emit(this.consulta);
    this.cerrar();
  }

  // ---------- Tipos: un toque incluye, otro excluye, otro quita ----------

  estadoTipo(t: string): 'si' | 'no' | '' { return this.f.tipos[t] ?? ''; }
  rotarTipo(t: string): void {
    const e = this.f.tipos[t];
    if (!e) { this.f.tipos[t] = 'si'; } else if (e === 'si') { this.f.tipos[t] = 'no'; } else { delete this.f.tipos[t]; }
    this.actualizar();
  }
  get subtiposElegidos(): string[] {
    const fijos = new Set([...TIPOS_PRINCIPALES, ...SUPERTIPOS].map(t => t.en));
    return Object.keys(this.f.tipos).filter(t => !fijos.has(t));
  }
  get sugerenciasSubtipo(): string[] {
    const b = this.buscaSubtipo.trim().toLowerCase();
    if (b.length < 2) { return []; }
    return this.subtipos.filter(s => s.toLowerCase().includes(b) || tipoEnEspanol(s).toLowerCase().includes(b)).slice(0, 8);
  }
  anadirSubtipo(s: string): void { this.f.tipos[s.toLowerCase()] = 'si'; this.buscaSubtipo = ''; this.actualizar(); }
  tipoEs(t: string): string { return tipoEnEspanol(t); }

  // ---------- Colores ----------

  tieneColor(c: string): boolean { return this.f.colores.includes(c); }
  alternarColor(c: string): void {
    if (c === 'C') { this.f.colores = this.tieneColor('C') ? [] : ['C']; }
    else {
      const sin = this.f.colores.filter(x => x !== 'C');
      this.f.colores = sin.includes(c) ? sin.filter(x => x !== c) : [...sin, c].sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b));
    }
    this.actualizar();
  }

  // ---------- Coste, rareza, habilidades, detalles ----------

  elegirCoste(n: number): void { this.f.coste = this.f.coste === n ? null : n; if (n === 7 && this.f.coste === 7) { this.f.costeOp = '>='; } this.actualizar(); }
  alternar(lista: string[], v: string): void {
    const i = lista.indexOf(v);
    if (i >= 0) { lista.splice(i, 1); } else { lista.push(v); }
    this.actualizar();
  }
  tiene(lista: string[], v: string): boolean { return lista.includes(v); }
  get habilidadesVisibles() { return this.verTodasHabilidades ? this.habilidades : this.habilidades.slice(0, 15); }

  // ---------- Edición ----------

  get sugerenciasEdicion() {
    const b = this.buscaEdicion.trim().toLowerCase();
    if (!b) { return []; }
    return this.ediciones.filter(e => e.name.toLowerCase().includes(b) || e.code === b).slice(0, 8);
  }
  elegirEdicion(code: string): void { this.f.edicion = code; this.buscaEdicion = ''; this.actualizar(); }
  get edicionElegida() { return this.ediciones.find(e => e.code === this.f.edicion); }

  get ayudaModo(): string { return this.modos.find(m => m.v === this.f.modoColor)?.ayuda ?? ''; }

  numero(v: any): number | null { return v === '' || v == null || isNaN(+v) ? null : +v; }
}
