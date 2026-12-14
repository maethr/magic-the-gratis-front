import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { Copia } from 'src/app/core/models/copia';
import { formato, Formato } from 'src/app/core/models/formatos';
import { GRUPOS, LineaMazo, grupoDe, validar } from 'src/app/core/models/validador';

interface Compartido { nombre: string; tipo: string; cambio?: boolean; formato?: string; descripcion?: string; portada?: string; usuario: string; copias: Copia[]; }

/** Un álbum o mazo compartido por enlace: se ve sin cuenta y no se puede tocar. */
import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-publico',
  templateUrl: './publico.component.html',
  styleUrls: ['./publico.component.css']
})
export class PublicoComponent implements OnInit {

  datos: Compartido | null = null;
  enlace = '';
  lineas: LineaMazo[] = [];
  cargando = true;
  falta = false;
  f: Formato = formato('libre');
  arte: string | null = null;

  valor = 0;
  cartas = 0;
  grupos: { grupo: string; filas: { nombre: string; n: number; carta: any }[]; n: number }[] = [];
  banquillo: { nombre: string; n: number; carta: any }[] = [];
  comandantes: any[] = [];
  legal = false;
  problemas = 0;
  visor: any = null;

  constructor(
    private ruta: ActivatedRoute,
    private http: HttpClient,
    private copias: CopiasService,
    public usuarios: UsuarioService,
    public tinte: TinteService
  ) { }

  ngOnInit(): void {
    const enlace = this.ruta.snapshot.paramMap.get('enlace');
    this.enlace = enlace ?? '';
    this.http.get<Compartido>(`/collector/publico/${enlace}`).subscribe({
      next: d => {
        this.datos = d; this.f = formato(d.formato);
        this.copias.conCartas(d.copias.map(c => ({ ...c, albumId: 0 }))).subscribe(ls => {
          this.lineas = ls; this.calcular(); this.cargando = false;
        });
      },
      error: () => { this.falta = true; this.cargando = false; }
    });
  }

  get esMazo(): boolean { return this.datos?.tipo === 'mazo'; }

  private calcular(): void {
    this.valor = this.copias.valor(this.lineas).total;
    this.cartas = this.lineas.reduce((s, l) => s + l.copia.cantidad, 0);
    const portada = this.lineas.find(l => l.carta.id === this.datos?.portada)?.carta
      ?? this.lineas.find(l => l.copia.zona === 'comandante')?.carta ?? this.lineas[0]?.carta;
    this.arte = portada?.image_uris?.art_crop ?? portada?.card_faces?.[0]?.image_uris?.art_crop ?? null;
    if (portada) { this.tinte.set(this.tinte.deCarta(portada)); }
    if (!this.esMazo) { return; }
    const juntar = (ls: LineaMazo[]) => {
      const m = new Map<string, { nombre: string; n: number; carta: any }>();
      for (const l of ls) { const e = m.get(l.carta.name) ?? { nombre: l.carta.name, n: 0, carta: l.carta }; e.n += l.copia.cantidad; m.set(l.carta.name, e); }
      return [...m.values()];
    };
    const principal = juntar(this.lineas.filter(l => l.copia.zona === 'principal'));
    this.grupos = GRUPOS.map(g => {
      const filas = principal.filter(f => grupoDe(f.carta) === g).sort((a, b) => (a.carta.cmc ?? 0) - (b.carta.cmc ?? 0) || a.nombre.localeCompare(b.nombre));
      return { grupo: g, filas, n: filas.reduce((s, f) => s + f.n, 0) };
    }).filter(g => g.filas.length);
    this.banquillo = juntar(this.lineas.filter(l => l.copia.zona === 'banquillo'));
    this.comandantes = this.lineas.filter(l => l.copia.zona === 'comandante').map(l => l.carta);
    const avisos = validar(this.lineas, this.f);
    this.problemas = avisos.filter(a => a.gravedad === 'error').length;
    this.legal = avisos.length === 0;
    this.visor = this.comandantes[0] ?? principal[0]?.carta ?? null;
  }

  imagen(c: any): string { return c?.image_uris?.normal ?? c?.card_faces?.[0]?.image_uris?.normal ?? ''; }
  ver(c: any): void { this.visor = c; }
}
