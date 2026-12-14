import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { grupoDe } from 'src/app/core/models/validador';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';

interface Pieza { uid: number; carta: any; girada: boolean; }

/**
 * Mesa de prueba: se baraja el mazo, se roba y se juega solo (sin rival) para ver cómo sale
 * en los primeros turnos. Mulligan de Londres: robas 7 y pones tantas al fondo como mulligans.
 */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-mesa-prueba',
  templateUrl: './mesa-prueba.component.html',
  styleUrls: ['./mesa-prueba.component.css']
})
export class MesaPruebaComponent implements OnChanges {
  /** Cartas del principal, una por copia. */
  @Input() cartas: any[] = [];
  @Input() comandantes: any[] = [];
  @Input() vidasIniciales = 20;
  @Output() cerrar = new EventEmitter<void>();

  private siguiente = 1;
  biblioteca: Pieza[] = [];
  mano: Pieza[] = [];
  tierras: Pieza[] = [];
  campo: Pieza[] = [];
  cementerio: Pieza[] = [];
  mando: Pieza[] = [];
  turno = 1;
  vidas = 20;
  mulligans = 0;
  /** Cartas que aún hay que poner al fondo tras un mulligan. */
  alFondo = 0;
  tierraEsteTurno = false;
  aviso = '';

  /** Impresión en español de cada carta (por oracle), si el usuario lo prefiere y existe. */
  private es = new Map<string, any>();

  constructor(private scryfall: ScryfallService, private prefs: PreferenciasService, private cd: ChangeDetectorRef) { }

  ngOnChanges(): void {
    this.empezar(true);
    if (!this.prefs.valor.espanol) { return; }
    const oracles = [...this.cartas, ...this.comandantes].map(c => c?.oracle_id).filter(Boolean);
    this.scryfall.enEspanol(oracles).subscribe(m => { this.es = m; this.cd.markForCheck(); });
  }

  private pieza(carta: any): Pieza { return { uid: this.siguiente++, carta, girada: false }; }

  empezar(deCero: boolean): void {
    this.mulligans = deCero ? 0 : this.mulligans + 1;
    this.biblioteca = this.cartas.map(c => this.pieza(c));
    for (let i = this.biblioteca.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.biblioteca[i], this.biblioteca[j]] = [this.biblioteca[j], this.biblioteca[i]];
    }
    this.mano = this.biblioteca.splice(0, 7);
    this.tierras = []; this.campo = []; this.cementerio = [];
    this.mando = this.comandantes.map(c => this.pieza(c));
    this.turno = 1; this.vidas = this.vidasIniciales; this.tierraEsteTurno = false;
    // En Commander el primer mulligan es gratis
    this.alFondo = Math.max(0, this.mulligans - (this.comandantes.length ? 1 : 0));
    this.aviso = this.alFondo ? `Elige ${this.alFondo === 1 ? 'una carta' : this.alFondo + ' cartas'} de tu mano para ponerla${this.alFondo === 1 ? '' : 's'} al fondo de la biblioteca.` : '';
  }

  robar(): void {
    const c = this.biblioteca.shift();
    if (c) { this.mano = [...this.mano, c]; } else { this.aviso = 'No te quedan cartas en la biblioteca.'; }
  }

  /** Endereza todo, roba y pasa al turno siguiente. */
  siguienteTurno(): void {
    this.turno++;
    this.tierraEsteTurno = false;
    [...this.tierras, ...this.campo].forEach(p => p.girada = false);
    this.aviso = '';
    this.robar();
  }

  esTierra(p: Pieza): boolean { return grupoDe(p.carta) === 'Tierras'; }
  private esHechizo(p: Pieza): boolean { return ['Instantáneos', 'Conjuros'].includes(grupoDe(p.carta)); }

  /** Jugar una carta de la mano: la tierra va a su fila, los instantáneos y conjuros al cementerio y el resto al campo. */
  jugar(p: Pieza): void {
    this.mano = this.mano.filter(x => x !== p);
    if (this.alFondo) {
      this.biblioteca = [...this.biblioteca, p];
      this.alFondo--;
      this.aviso = this.alFondo ? `Te queda${this.alFondo === 1 ? '' : 'n'} ${this.alFondo} por poner al fondo.` : 'Listo. Tu mano final.';
      return;
    }
    if (this.esTierra(p)) {
      this.aviso = this.tierraEsteTurno ? 'Ojo: ya habías jugado una tierra este turno.' : '';
      this.tierraEsteTurno = true;
      this.tierras = [...this.tierras, p];
    } else if (this.esHechizo(p)) {
      this.cementerio = [p, ...this.cementerio];
      this.aviso = `${this.nombre(p)}: resuelto y al cementerio.`;
    } else {
      this.campo = [...this.campo, p];
      this.aviso = '';
    }
  }

  lanzarComandante(p: Pieza): void { this.mando = this.mando.filter(x => x !== p); this.campo = [...this.campo, p]; }

  girar(p: Pieza): void { p.girada = !p.girada; }

  /** Mueve una carta del campo o de las tierras a otra zona. */
  mover(p: Pieza, destino: 'cementerio' | 'mano' | 'mando'): void {
    this.tierras = this.tierras.filter(x => x !== p);
    this.campo = this.campo.filter(x => x !== p);
    p.girada = false;
    if (destino === 'cementerio') { this.cementerio = [p, ...this.cementerio]; }
    else if (destino === 'mano') { this.mano = [...this.mano, p]; }
    else { this.mando = [...this.mando, p]; }
  }

  get manaDisponible(): number { return this.tierras.filter(t => !t.girada).length; }
  get tierrasEnMano(): number { return this.mano.filter(p => this.esTierra(p)).length; }

  nombre(p: Pieza): string { return this.es.get(p.carta.oracle_id)?.printed_name || p.carta.printed_name || p.carta.name; }
  imagen(c: any): string | undefined {
    const v = this.es.get(c?.oracle_id) ?? c;
    return v?.image_uris?.normal ?? v?.card_faces?.[0]?.image_uris?.normal ?? c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal;
  }
  coste(p: Pieza): number { return p.carta.cmc ?? 0; }
  abs(n: number): number { return Math.abs(n); }
  porUid(_: number, p: Pieza): number { return p.uid; }
}
