import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { Nivel, estimarNivel } from 'src/app/core/models/nivel';
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ArchidektService, CartaPopular, FORMATOS_ARCHIDEKT, MazoPopularDetalle, imagenScryfall } from 'src/app/core/services/data/archidekt.service';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { Zona } from 'src/app/core/models/copia';
import { forkJoin } from 'rxjs';

interface Grupo { titulo: string; cartas: CartaPopular[]; total: number; }

/** Orden y nombre en español de los tipos, como se agrupan en un mazo. */
const TIPOS: [string, string][] = [
  ['Creature', 'Criaturas'], ['Planeswalker', 'Planeswalkers'], ['Battle', 'Batallas'], ['Instant', 'Instantáneos'],
  ['Sorcery', 'Conjuros'], ['Artifact', 'Artefactos'], ['Enchantment', 'Encantamientos'], ['Land', 'Tierras'],
];

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-mazo-popular',
  templateUrl: './mazo-popular.component.html',
  styleUrls: ['./mazo-popular.component.css']
})
export class MazoPopularComponent implements OnInit {
  mazo: MazoPopularDetalle | null = null;
  comandantes: CartaPopular[] = [];
  grupos: Grupo[] = [];
  banquillo: CartaPopular[] = [];
  curva: { coste: string; n: number }[] = [];
  maxCurva = 1;
  total = 0;
  error = false;
  copiando = false;
  img = imagenScryfall;

  /** La descripción del autor con los enlaces convertidos en enlaces cortos («youtube.com»), no en texto crudo. */
  get trozos(): { texto: string; url?: string }[] {
    const d: string = (this as any).mazo?.descripcion ?? '';
    if (d === this.trozosDe) { return this.trozosCache; }
    this.trozosDe = d;
    const partes: { texto: string; url?: string }[] = [];
    let ultimo = 0;
    for (const m of d.matchAll(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g)) {
      if (m.index! > ultimo) { partes.push({ texto: d.slice(ultimo, m.index) }); }
      let host = m[0];
      try { host = new URL(m[0]).hostname.replace(/^www\./, ''); } catch { /* se deja el enlace tal cual */ }
      partes.push({ texto: host, url: m[0] });
      ultimo = m.index! + m[0].length;
    }
    if (ultimo < d.length) { partes.push({ texto: d.slice(ultimo) }); }
    return this.trozosCache = partes;
  }
  private trozosDe = '';
  private trozosCache: { texto: string; url?: string }[] = [];

  constructor(
    private ruta: ActivatedRoute, private router: Router, private archidekt: ArchidektService,
    private copias: CopiasService, public usuarios: UsuarioService, private aviso: AvisoService,
    private scryfall: ScryfallService
  ) { }

  /** Precio de cada carta (media de Cardmarket que da Scryfall), el del mazo entero y el de lo que falta. */
  private precios = new Map<string, number>();
  precioMazo: number | null = null;
  precioFalta: number | null = null;
  nivel: Nivel | null = null;
  verNivel = false;

  private calcularPrecios(): void {
    const m = this.mazo; if (!m) { return; }
    const cuentan = m.cartas.filter(c => c.zona !== 'banquillo');
    const eur = (c: CartaPopular) => this.precios.get(c.scryfallId) ?? 0;
    this.precioMazo = this.precios.size ? cuentan.reduce((s, c) => s + c.cantidad * eur(c), 0) : null;
    this.precioFalta = this.precios.size && this.usuarios.logueado && this.tienes.size
      ? cuentan.reduce((s, c) => s + (c.cantidad - this.tieneDe(c)) * eur(c), 0) : null;
  }

  private cargarCartas(m: MazoPopularDetalle): void {
    this.scryfall.coleccion(m.cartas.map(c => c.scryfallId).filter(Boolean)).subscribe(cartas => {
      cartas.forEach((c, id) => { const v = c?.prices?.eur ?? c?.prices?.eur_foil; if (v) { this.precios.set(id, +v); } });
      this.calcularPrecios();
      if (/commander/i.test(this.formatoNombre)) {
        this.scryfall.gameChangers().subscribe({
          next: gc => { this.nivel = estimarNivel(m.cartas.filter(c => c.zona !== 'banquillo').map(c => cartas.get(c.scryfallId) ?? { name: c.nombre }), gc); },
          error: () => {}
        });
      }
    });
  }

  get formatoNombre(): string { return FORMATOS_ARCHIDEKT.find(f => f.id === this.mazo?.formato)?.nombre ?? 'Otro formato'; }

  /** Con sesión: cuántas copias de cada carta tienes ya en tus álbumes (en cualquier impresión). */
  tienes = new Map<CartaPopular, number>();
  tengo = 0;
  faltan = 0;
  soloFaltan = false;
  tieneDe(c: CartaPopular): number { return Math.min(c.cantidad, this.tienes.get(c) ?? 0); }

  ngOnInit(): void {
    this.archidekt.mazo(this.ruta.snapshot.paramMap.get('id')!).subscribe({
      next: m => {
        this.mazo = m; this.ordenar(m); document.title = `${m.nombre} · Mazos populares`;
        this.cargarCartas(m);
        if (this.usuarios.logueado) {
          forkJoin([this.copias.todas(), this.copias.albumes()]).subscribe(([, albumes]) => {
            for (const c of m.cartas) { this.tienes.set(c, this.copias.cuantasDeOracle(c.oracleId, albumes)); }
            const cuentan = m.cartas.filter(c => c.zona !== 'banquillo');
            this.tengo = cuentan.reduce((n, c) => n + this.tieneDe(c), 0);
            this.faltan = this.total - this.tengo;
            this.calcularPrecios();
          });
        }
      },
      error: () => this.error = true
    });
  }

  private ordenar(m: MazoPopularDetalle): void {
    this.comandantes = m.cartas.filter(c => c.zona === 'comandante');
    this.banquillo = m.cartas.filter(c => c.zona === 'banquillo');
    const principal = m.cartas.filter(c => c.zona === 'principal');
    const usados = new Set<CartaPopular>();
    this.grupos = TIPOS.map(([en, es]) => {
      // Una carta va al primer grupo que le corresponde (una criatura artefacto va con las criaturas)
      const cartas = principal.filter(c => !usados.has(c) && (c.tipos ?? []).includes(en)).sort((a, b) => a.coste - b.coste || a.nombre.localeCompare(b.nombre));
      cartas.forEach(c => usados.add(c));
      return { titulo: es, cartas, total: cartas.reduce((n, c) => n + c.cantidad, 0) };
    }).filter(g => g.cartas.length);
    const resto = principal.filter(c => !usados.has(c));
    if (resto.length) { this.grupos.push({ titulo: 'Otras', cartas: resto, total: resto.reduce((n, c) => n + c.cantidad, 0) }); }
    this.total = m.cartas.filter(c => c.zona !== 'banquillo').reduce((n, c) => n + c.cantidad, 0);
    const cuenta = new Map<number, number>();
    for (const c of [...principal, ...this.comandantes]) {
      if ((c.tipos ?? []).includes('Land')) { continue; }
      const k = Math.min(7, Math.floor(c.coste ?? 0));
      cuenta.set(k, (cuenta.get(k) ?? 0) + c.cantidad);
    }
    this.curva = Array.from({ length: 8 }, (_, k) => ({ coste: k === 7 ? '7+' : String(k), n: cuenta.get(k) ?? 0 }));
    this.maxCurva = Math.max(1, ...this.curva.map(c => c.n));
  }

  copiar(): void {
    const m = this.mazo; if (!m || this.copiando) { return; }
    if (!this.usuarios.logueado) { this.router.navigate(['/login'], { queryParams: { volver: this.router.url } }); return; }
    this.copiando = true;
    const clave = FORMATOS_ARCHIDEKT.find(f => f.id === m.formato)?.clave ?? 'libre';
    const copias = m.cartas.map(c => ({
      scryfallId: c.scryfallId, nombre: c.nombre, oracleId: c.oracleId, cantidad: c.cantidad,
      acabado: c.foil ? 'foil' : 'normal', zona: c.zona as Zona
    }));
    this.copias.crearAlbum({ nombre: m.nombre.slice(0, 80), tipo: 'mazo', formato: clave, descripcion: `Copiado de Archidekt (${m.autor ?? 'anónimo'}): ${m.enlace}` }).subscribe({
      next: nuevo => this.copias.lote(nuevo.id, copias as any).subscribe({
        next: () => { this.aviso.mostrar(`«${m.nombre}» está en tus mazos`); this.router.navigate(['/mazo', nuevo.id]); },
        error: () => { this.copiando = false; this.aviso.mostrar('El mazo se creó, pero no se pudieron añadir las cartas.'); }
      }),
      error: () => { this.copiando = false; this.aviso.mostrar('No se ha podido copiar el mazo.'); }
    });
  }

  porId = (_: number, c: CartaPopular) => c.scryfallId + c.zona;
}
