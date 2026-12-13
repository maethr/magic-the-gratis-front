import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import Swal from 'sweetalert2';
import { Album } from '../album/album';
import { ColeccionService } from '../../core/services/data/coleccion.service';
import { AlbumService } from 'src/app/core/services/data/album.service';
import { Usuario } from '../../core/models/usuario';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-coleccion',
  templateUrl: './coleccion.component.html',
  styleUrls: ['./coleccion.component.css']
})
export class ColeccionComponent implements OnInit {

  usuario: Usuario;
  albums: Album[];
  paginador: any;
  paginasLista: number[] = [];

  /** Arte de la primera carta de cada álbum; null si el álbum está vacío. */
  portadas: Record<string, string | null> = {};
  colores: Record<string, string[]> = {};
  totales: Record<string, number> = {};

  constructor(
    private activatedRoute: ActivatedRoute,
    private coleccionService: ColeccionService,
    private albumService: AlbumService,
    private usuarioService: UsuarioService,
    private scryfallService: ScryfallService,
    private router: Router,
    public tinte: TinteService,
    private aviso: AvisoService
  ) {
    this.usuario = this.usuarioService.usuario;
  }

  ngOnInit(): void {
    if (!this.usuario?.username) {
      this.router.navigate(['/login']);
      return;
    }
    this.activatedRoute.paramMap.subscribe(params => {
      this.obtenerAlbumes(+params.get('page') || 0);
    });
  }

  cuantas(id: string): string {
    const n = this.totales[id];
    if (n === undefined) { return ' '; }
    return n === 0 ? 'Vacío' : `${n} ${n === 1 ? 'carta' : 'cartas'}`;
  }

  obtenerAlbumes(pagina: number): void {
    this.coleccionService.getAlbumes(this.usuario.username, pagina.toString()).subscribe(response => {
      this.albums = response.content as Album[];
      this.paginador = response;
      this.paginasLista = Array.from({ length: response.totalPages ?? 0 }, (_, i) => i);
      this.albums.forEach(a => this.cargarPortada(a));
    });
  }

  /** Pide la primera carta del álbum y usa su ilustración como tapa. */
  private cargarPortada(album: Album): void {
    this.albumService.getPaginaAlbum(+album.id, 0, 1).subscribe(r => {
      this.totales[album.id] = r.totalElements ?? 0;
      const primera = r.content?.[0];
      if (!primera) { this.portadas[album.id] = null; return; }
      this.scryfallService.getCard(primera.scryfallId ?? primera.id).subscribe({
        next: c => {
          this.portadas[album.id] = c.image_uris?.art_crop ?? c.card_faces?.[0]?.image_uris?.art_crop ?? null;
          this.colores[album.id] = this.tinte.deCarta(c);
        },
        error: () => this.portadas[album.id] = null
      });
    });
  }

  crearAlbum(): void {
    Swal.fire({
      title: 'Nuevo álbum',
      input: 'text',
      inputLabel: 'Ponle un nombre',
      inputPlaceholder: 'Por ejemplo, Dragones',
      showCancelButton: true,
      confirmButtonText: 'Crear álbum',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      inputValidator: value => value?.trim() ? null : 'El álbum necesita un nombre.'
    }).then(result => {
      if (result.isConfirmed) {
        const nombre = result.value.trim();
        this.coleccionService.createAlbum(nombre, this.usuario.username).subscribe(response => {
          this.router.navigate(['album', response.id]);
          this.aviso.mostrar(`Álbum «${nombre}» creado`);
        });
      }
    });
  }
}
