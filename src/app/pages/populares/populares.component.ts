import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ArchidektService, FORMATOS_ARCHIDEKT, MazoPopular } from 'src/app/core/services/data/archidekt.service';

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-populares',
  templateUrl: './populares.component.html',
  styleUrls: ['./populares.component.css']
})
export class PopularesComponent implements OnInit {
  formatos = FORMATOS_ARCHIDEKT;
  formato = 3;
  orden = '-viewCount';
  texto = '';
  pagina = 1;
  mazos: MazoPopular[] = [];
  hayMas = false;
  cargando = true;
  error = false;

  constructor(private archidekt: ArchidektService, private ruta: ActivatedRoute, private router: Router) { }

  ngOnInit(): void {
    this.ruta.queryParamMap.subscribe(q => {
      this.formato = +(q.get('formato') ?? 3) || 3;
      this.orden = q.get('orden') === '-updatedAt' ? '-updatedAt' : '-viewCount';
      this.texto = q.get('q') ?? '';
      this.pagina = Math.max(1, +(q.get('p') ?? 1) || 1);
      this.cargar();
    });
  }

  private cargar(): void {
    this.cargando = true; this.error = false;
    this.archidekt.mazos(this.formato, this.orden, this.texto.trim(), this.pagina).subscribe({
      next: r => { this.mazos = r.mazos; this.hayMas = r.hayMas; this.cargando = false; },
      error: () => { this.mazos = []; this.cargando = false; this.error = true; }
    });
  }

  ir(cambios: Record<string, any>): void {
    const q = { formato: this.formato, orden: this.orden, q: this.texto.trim() || null, p: 1, ...cambios };
    this.router.navigate([], { queryParams: { ...q, p: q.p > 1 ? q.p : null }, queryParamsHandling: '' });
    if (cambios['p']) { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  /** Colores del mazo, de más a menos presente, para pintar sus pips. */
  pips(m: MazoPopular): string {
    return Object.entries(m.colores ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([c]) => `{${c}}`).join('') || '{C}';
  }

  nombreFormato(id: number): string { return FORMATOS_ARCHIDEKT.find(f => f.id === id)?.nombre ?? ''; }
  porId = (_: number, m: MazoPopular) => m.id;
}
