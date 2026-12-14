import { PreferenciasService } from 'src/app/core/services/local/preferencias.service';
import { Component, OnInit, ChangeDetectionStrategy, ElementRef, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { AlbumInfo, Copia, TipoAlbum } from 'src/app/core/models/copia';
import { FORMATOS_MAZO } from 'src/app/core/models/formatos';

import { CompartidoModule } from '../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-coleccion',
  templateUrl: './coleccion.component.html',
  styleUrls: ['./coleccion.component.css']
})
export class ColeccionComponent implements OnInit {

  @ViewChild('nuevo') nuevo!: ElementRef<HTMLDialogElement>;

  todos: AlbumInfo[] = [];
  cargando = true;
  /** Ilustración de portada y colores de cada álbum. */
  portadas: Record<number, string | null> = {};
  colores: Record<number, string[]> = {};
  copiasPor: Record<number, number> = {};
  /** Identidad de color de cada mazo, en orden WUBRG, como símbolos de maná. */
  identidad: Record<number, string> = {};
  valorPor: Record<number, number> = {};

  cartasTotales = 0;
  valorTotal = 0;

  // Diálogo de creación
  nombreNuevo = '';
  tipoNuevo: TipoAlbum = 'album';
  formatoNuevo = 'commander';
  readonly formatos = FORMATOS_MAZO;

  constructor(
    private prefs: PreferenciasService,
    private copias: CopiasService,
    public usuarios: UsuarioService,
    private router: Router,
    public tinte: TinteService,
    private aviso: AvisoService
  ) { }

  readonly estantes = [
    { tipo: 'album' as const, titulo: 'Álbumes', vacio: 'Empieza un álbum' },
    { tipo: 'mazo' as const, titulo: 'Mazos', vacio: 'Monta un mazo' },
    { tipo: 'deseos' as const, titulo: 'Listas de deseos', vacio: 'Apunta lo que buscas' },
  ];
  get primero() { return this.prefs.valor.primero; }
  get ordenados() { return [...this.estantes].sort((a, b) => (b.tipo === this.primero ? 1 : 0) - (a.tipo === this.primero ? 1 : 0)); }
  ponerPrimero(t: 'album' | 'mazo' | 'deseos'): void { this.prefs.cambiar({ primero: t }); }
  lista(t: string): AlbumInfo[] { return t === 'album' ? this.albumes : t === 'mazo' ? this.mazos : this.deseos; }

  get albumes(): AlbumInfo[] { return this.todos.filter(a => a.tipo === 'album'); }
  get deseos(): AlbumInfo[] { return this.todos.filter(a => a.tipo === 'deseos'); }
  get mazos(): AlbumInfo[] { return this.todos.filter(a => a.tipo === 'mazo'); }

  ngOnInit(): void {
    this.copias.albumes().subscribe(as => {
      this.todos = as;
      this.copias.todas().subscribe(cs => this.calcular(cs));
    });
  }

  private calcular(cs: Copia[]): void {
    const primeras = new Map<number, string>();
    for (const c of cs) {
      this.copiasPor[c.albumId] = (this.copiasPor[c.albumId] ?? 0) + c.cantidad;
      if (!primeras.has(c.albumId)) { primeras.set(c.albumId, c.scryfallId); }
    }
    // En un mazo la portada es el comandante si lo hay
    for (const c of cs) { if (c.zona === 'comandante') { primeras.set(c.albumId, c.scryfallId); } }
    const portadaDe = (a: AlbumInfo) => a.portada || primeras.get(a.id);
    this.copias.conCartas(cs).subscribe(lineas => {
      const deColeccion = new Set(this.albumes.map(a => a.id));
      this.cartasTotales = 0; this.valorTotal = 0;
      for (const a of this.todos) {
        const suyas = lineas.filter(l => l.copia.albumId === a.id);
        this.valorPor[a.id] = this.copias.valor(suyas).total;
        if (a.tipo === 'mazo') {
          const cols = new Set(suyas.flatMap(l => l.carta.color_identity ?? []));
          const orden = ['W', 'U', 'B', 'R', 'G'].filter(c => cols.has(c));
          this.identidad[a.id] = suyas.length ? (orden.length ? orden : ['C']).map(c => `{${c}}`).join('') : '';
        }
        if (deColeccion.has(a.id)) {
          this.valorTotal += this.valorPor[a.id];
          this.cartasTotales += suyas.reduce((n, l) => n + l.copia.cantidad, 0);
        }
      }
      // Portadas: la elegida o la primera carta; se piden juntas
      const ids = this.todos.map(portadaDe).filter(Boolean) as string[];
      this.copias.conCartas(ids.map((id, i) => ({ id: -i, scryfallId: id } as Copia))).subscribe(ps => {
        const porId = new Map(ps.map(p => [p.carta.id, p.carta]));
        for (const a of this.todos) {
          const c = porId.get(portadaDe(a) ?? '');
          this.portadas[a.id] = c ? (c.image_uris?.art_crop ?? c.card_faces?.[0]?.image_uris?.art_crop ?? null) : null;
          this.colores[a.id] = c ? this.tinte.deCarta(c) : [];
        }
        this.cargando = false;
      });
    });
  }

  cuantas(a: AlbumInfo): string {
    const n = this.copiasPor[a.id] ?? 0;
    return n === 0 ? 'Vacío' : `${n} ${n === 1 ? 'carta' : 'cartas'}`;
  }

  enlace(a: AlbumInfo): any[] { return a.tipo === 'mazo' ? ['/mazo', a.id] : ['/album', a.id]; }

  resumenFormato(clave?: string): string { return this.formatos.find(f => f.clave === clave)?.resumen ?? ''; }
  nombreFormato(clave?: string): string { return this.formatos.find(f => f.clave === clave)?.nombre ?? 'Libre'; }

  abrirNuevo(tipo: TipoAlbum = 'album'): void {
    this.tipoNuevo = tipo;
    this.nombreNuevo = '';
    this.nuevo.nativeElement.showModal();
  }

  crear(): void {
    const nombre = this.nombreNuevo.trim() || (this.tipoNuevo === 'deseos' ? 'Lo que busco' : this.tipoNuevo === 'mazo' ? 'Mazo nuevo' : 'Álbum nuevo');
    this.copias.crearAlbum({ nombre, tipo: this.tipoNuevo, formato: this.tipoNuevo === 'mazo' ? this.formatoNuevo : undefined }).subscribe(a => {
      this.nuevo.nativeElement.close();
      this.aviso.mostrar(`«${a.nombre}» creado`);
      this.router.navigate(this.enlace(a));
    });
  }
}
