import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { Carta } from 'src/app/core/models/carta';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { PuertaService } from 'src/app/core/services/local/puerta.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { AlbumInfo } from 'src/app/core/models/copia';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-buscador',
  templateUrl: './buscador.component.html',
  styleUrls: ['./buscador.component.css']
})
export class BuscadorComponent implements OnInit {

  cartas: Carta[] = [];
  textoBuscado = '';
  consulta = '';
  tipoBusqueda = 'cards';
  densidad: 'comoda' | 'compacta' = 'comoda';

  total = 0;
  pagina = 1;
  hayMas = false;
  desde = 0;

  cargando = false;
  cargandoMas = false;
  sinResultados = false;
  fallo = false;

  esqueletos = Array.from({ length: 12 });

  ejemplos = [
    { q: 'Lightning Bolt', texto: 'Una carta por su nombre' },
    { q: 't:dragon r:mythic', texto: 'Dragones míticos' },
    { q: 'c:u o:"draw a card" cmc<=2', texto: 'Robo azul barato' },
    { q: 't:land is:fullart', texto: 'Tierras de arte completo' },
  ];

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private scryfallService: ScryfallService,
    public copias: CopiasService,
    public usuarios: UsuarioService,
    private puerta: PuertaService,
    private aviso: AvisoService
  ) { }

  /** Álbum donde cae cada + del buscador. */
  destinos: AlbumInfo[] = [];
  destino: number | null = null;
  anadidas = 0;
  latido = false;
  todasAlbumes: AlbumInfo[] = [];

  private cargarDestinos(): void {
    if (!this.usuarios.logueado) { return; }
    this.copias.albumes().subscribe(as => {
      this.todasAlbumes = as;
      this.destinos = as;
      const pedido = +(this.activatedRoute.snapshot.queryParamMap.get('en') ?? 0);
      const guardado = +(localStorage.getItem('magic.destino') ?? 0);
      const elegido = [pedido, guardado].find(id => id && as.some(a => a.id === id));
      this.destino = elegido ?? this.destinos[0]?.id ?? null;
    });
    this.copias.todas().subscribe();
  }

  cambiarDestino(): void {
    if (this.destino) { localStorage.setItem('magic.destino', String(this.destino)); }
  }

  get tipoDestino(): string { return this.todasAlbumes.find(a => a.id === this.destino)?.tipo ?? 'album'; }

  get nombreDestino(): string { return this.todasAlbumes.find(a => a.id === this.destino)?.nombre ?? ''; }

  tengo(carta: any): number { return this.usuarios.logueado ? this.copias.cuantas(carta.id, this.todasAlbumes) : 0; }

  /** El + de cada carta: con sesión, directo al álbum elegido; sin sesión, la puerta. */
  anadir(e: { carta: any; origen: HTMLElement }): void {
    if (!this.usuarios.logueado) {
      this.puerta.abrir({ carta: e.carta, accion: 'guardar', volver: '/carta/' + e.carta.id });
      return;
    }
    if (!this.destino) {
      this.copias.crearAlbum({ nombre: 'Mi colección' }).subscribe(a => {
        this.destinos = [a]; this.todasAlbumes = [a]; this.destino = a.id; this.cambiarDestino();
        this.anadir(e);
      });
      return;
    }
    this.volar(e.origen);
    this.copias.anadir(this.destino, e.carta).subscribe({
      next: () => {
        this.anadidas++;
        this.copias.todas().subscribe();
        this.aviso.mostrar(`${e.carta.printed_name || e.carta.name} en «${this.nombreDestino}»`, 1800);
      },
      error: () => this.aviso.mostrar('No se ha podido añadir. Inténtalo de nuevo.')
    });
  }

  /** Una copia de la carta vuela hasta la barra del álbum. */
  private volar(origen: HTMLElement): void {
    const barra = document.querySelector('.destino__icono') as HTMLElement | null;
    const img = origen?.querySelector('img') as HTMLImageElement | null;
    if (!barra || !img || matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
    const a = img.getBoundingClientRect(), b = barra.getBoundingClientRect();
    const fantasma = img.cloneNode() as HTMLImageElement;
    Object.assign(fantasma.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px',
      zIndex: '90', borderRadius: '4.75% / 3.5%', pointerEvents: 'none', boxShadow: '0 1rem 2rem rgb(0 0 0 / .6)' });
    document.body.appendChild(fantasma);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    fantasma.animate([
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(${dx * .5}px, ${dy * .5 - 80}px) scale(.55) rotate(-8deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(-16deg)`, opacity: .3 }
    ], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.then(() => {
      fantasma.remove();
      this.latido = true;
      setTimeout(() => this.latido = false, 450);
    });
  }

  ngOnInit(): void {
    this.cargarDestinos();
    const guardada = localStorage.getItem('densidad');
    if (guardada === 'compacta' || guardada === 'comoda') { this.densidad = guardada; }

    this.activatedRoute.paramMap.subscribe(params => {
      const tipo = params.get('tipo');
      this.tipoBusqueda = ['cards', 'art', 'prints'].includes(tipo) ? tipo : 'cards';
      this.textoBuscado = params.get('txt') ?? '';
      if (this.textoBuscado) {
        this.consultar();
      } else {
        this.cartas = [];
        this.consulta = '';
        this.sinResultados = false;
      }
    });
  }

  buscar(): void {
    const texto = this.textoBuscado?.trim();
    if (texto) {
      this.router.navigate(['buscar', this.tipoBusqueda, texto]);
    }
  }

  probar(q: string): void {
    this.textoBuscado = q;
    this.buscar();
  }

  cambiarDensidad(): void {
    localStorage.setItem('densidad', this.densidad);
  }

  private consultar(): void {
    this.cargando = true;
    this.sinResultados = false;
    this.fallo = false;
    this.pagina = 1;
    this.desde = 0;
    this.consulta = this.textoBuscado;
    this.scryfallService.search(this.textoBuscado, { unique: this.tipoBusqueda, page: 1 }).subscribe({
      next: r => {
        this.cartas = r.data as Carta[];
        this.total = r.total_cards ?? this.cartas.length;
        this.hayMas = !!r.has_more;
        this.cargando = false;
      },
      error: err => {
        this.cartas = [];
        this.total = 0;
        this.hayMas = false;
        this.cargando = false;
        if (err.status === 404) { this.sinResultados = true; } else { this.fallo = true; }
      }
    });
  }

  cargarMas(): void {
    this.cargandoMas = true;
    this.scryfallService.search(this.consulta, { unique: this.tipoBusqueda, page: this.pagina + 1 }).subscribe({
      next: r => {
        this.pagina++;
        this.desde = this.cartas.length;
        this.cartas = this.cartas.concat(r.data as Carta[]);
        this.hayMas = !!r.has_more;
        this.cargandoMas = false;
      },
      error: () => { this.cargandoMas = false; this.hayMas = false; }
    });
  }
}
