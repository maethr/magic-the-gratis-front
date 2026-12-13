import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { Carta } from 'src/app/core/models/carta';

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
  ) { }

  ngOnInit(): void {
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
