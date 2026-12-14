import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';

interface Grupo { anio: string; sets: any[]; }

/** Tipos de edición de Scryfall agrupados en familias que un jugador reconoce. */
const FAMILIAS: { id: string; nombre: string; tipos: string[] }[] = [
  { id: 'principales', nombre: 'Expansiones', tipos: ['expansion', 'core'] },
  { id: 'reediciones', nombre: 'Reediciones', tipos: ['masters', 'remastered', 'eternal', 'from_the_vault', 'spellbook', 'premium_deck'] },
  { id: 'commander', nombre: 'Commander', tipos: ['commander'] },
  { id: 'draft', nombre: 'Draft especial', tipos: ['draft_innovation'] },
  { id: 'mazos', nombre: 'Mazos y cajas', tipos: ['duel_deck', 'starter', 'box', 'arsenal', 'planechase', 'archenemy', 'vanguard'] },
  { id: 'otras', nombre: 'Promos y otras', tipos: ['promo', 'funny', 'masterpiece', 'memorabilia', 'token', 'minigame', 'treasure_chest', 'alchemy'] },
];

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-ediciones',
  templateUrl: './ediciones.component.html',
  styleUrls: ['./ediciones.component.css']
})
export class EdicionesComponent implements OnInit {
  familias = FAMILIAS;
  familia = 'principales';
  texto = '';
  todas: any[] = [];
  grupos: Grupo[] = [];
  cargando = true;
  error = false;
  /** Solo las ediciones que ya han salido; las anunciadas se ven aparte. */
  proximas: any[] = [];

  constructor(private scryfall: ScryfallService) { }

  ngOnInit(): void {
    const g = localStorage.getItem('magic.ediciones.familia');
    if (g && (g === 'todas' || FAMILIAS.some(f => f.id === g))) { this.familia = g; }
    this.scryfall.ediciones().subscribe({
      next: m => {
        // Fuera las solo digitales y las sub-ediciones (tokens, promos de una expansión): se ven dentro de su madre
        this.todas = [...m.values()].filter(s => !s.digital && s.card_count > 0)
          .sort((a, b) => (b.released_at ?? '').localeCompare(a.released_at ?? ''));
        this.cargando = false; this.filtrar();
      },
      error: () => { this.cargando = false; this.error = true; }
    });
  }

  elegir(f: string): void { this.familia = f; localStorage.setItem('magic.ediciones.familia', f); this.filtrar(); }

  filtrar(): void {
    const hoy = new Date().toISOString().slice(0, 10);
    const t = this.texto.trim().toLowerCase();
    const tipos = this.familia === 'todas' ? null : new Set(FAMILIAS.find(f => f.id === this.familia)!.tipos);
    const vale = (s: any) => (!tipos || tipos.has(s.set_type)) &&
      (!t || s.name.toLowerCase().includes(t) || s.code.toLowerCase() === t) &&
      (t || this.familia !== 'principales' || !s.parent_set_code);
    this.proximas = this.todas.filter(s => s.released_at > hoy && vale(s)).reverse();
    const mapa = new Map<string, any[]>();
    for (const s of this.todas) {
      if (s.released_at > hoy || !vale(s)) { continue; }
      const a = (s.released_at ?? '?').slice(0, 4);
      (mapa.get(a) ?? mapa.set(a, []).get(a)!).push(s);
    }
    this.grupos = [...mapa].map(([anio, sets]) => ({ anio, sets }));
  }

  get total(): number { return this.grupos.reduce((n, g) => n + g.sets.length, 0); }
  porCodigo = (_: number, s: any) => s.code;
  porAnio = (_: number, g: Grupo) => g.anio;
}
