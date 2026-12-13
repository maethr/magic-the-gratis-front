import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Album } from './album';
import { ColeccionService } from '../../core/services/data/coleccion.service';
import { Carta } from 'src/app/core/models/carta';
import { AlbumService } from 'src/app/core/services/data/album.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-album',
  templateUrl: './album.component.html',
  styleUrls: ['./album.component.css']
})
export class AlbumComponent implements OnInit {

  album: Album;
  id_album: number;
  cartas: Carta[];
  paginador: any;
  paginasLista: number[] = [];
  pagina = 0;
  cargando = true;
  densidad: 'comoda' | 'compacta' = 'comoda';
  esqueletos = Array.from({ length: 8 });

  constructor(
    private albumService: AlbumService,
    private albumesService: ColeccionService,
    private activatedRoute: ActivatedRoute,
    private router: Router
  ) { }

  get tamPagina(): number {
    return this.densidad === 'compacta' ? 30 : 16;
  }

  ngOnInit(): void {
    const guardada = localStorage.getItem('densidad');
    if (guardada === 'compacta' || guardada === 'comoda') { this.densidad = guardada; }

    this.activatedRoute.paramMap.subscribe(params => {
      this.pagina = +params.get('page') || 0;
      const id = +params.get('id');
      if (id !== this.id_album) {
        this.id_album = id;
        this.albumesService.getAlbum(id).subscribe(response => this.album = response as Album);
      }
      this.obtenerCartas(this.pagina);
    });
  }

  cambiarDensidad(): void {
    localStorage.setItem('densidad', this.densidad);
    if (this.pagina !== 0) {
      this.router.navigate(['/album', this.id_album]);
    } else {
      this.obtenerCartas(0);
    }
  }

  obtenerCartas(pagina: number): void {
    this.cargando = true;
    this.albumService.getPaginaAlbum(this.id_album, pagina, this.tamPagina).subscribe(response => {
      this.cartas = response.content as Carta[];
      this.paginador = response;
      this.paginasLista = Array.from({ length: response.totalPages ?? 0 }, (_, i) => i);
      this.cargando = false;
    });
  }
}
