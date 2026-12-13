import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AvisoService } from '../../core/services/local/aviso.service';
import { Md5 } from 'ts-md5';

import { Album } from '../album/album';

import { ColeccionService } from '../../core/services/data/coleccion.service';
import { AlbumService } from 'src/app/core/services/data/album.service';


@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-opciones-album',
  templateUrl: './opciones-album.component.html',
  styleUrls: ['./opciones-album.component.css']
})
export class OpcionesAlbumComponent implements OnInit {

  id_album: number;
  nuevoNombre = '';

  album: Album;
  albumEditado: Album;

  constructor(
    private albumService: AlbumService,
    private albumesService: ColeccionService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private aviso: AvisoService
  ) {
    this.albumEditado = new Album;
  }

  ngOnInit(): void {
    this.activatedRoute.paramMap.subscribe(params =>{
      this.id_album = +params.get('id');
      this.albumesService.getAlbum(this.id_album).subscribe(
        response => {
          this.album = response as Album;
        }
      );
    });
  }

  editar(): void {
    const nombre = this.nuevoNombre?.trim();
    if (!nombre) { return; }
    this.albumService.update(this.album.id, nombre).subscribe(response => {
      this.album = response;
      this.aviso.mostrar(`Ahora se llama «${nombre}»`);
      this.router.navigate(['/album', this.album.id]);
    });
  }

}
