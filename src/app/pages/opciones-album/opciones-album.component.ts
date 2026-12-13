import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import Swal from 'sweetalert2';
import { AvisoService } from '../../core/services/local/aviso.service';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { AlbumInfo } from 'src/app/core/models/copia';
import { FORMATOS_MAZO } from 'src/app/core/models/formatos';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-opciones-album',
  templateUrl: './opciones-album.component.html',
  styleUrls: ['./opciones-album.component.css']
})
export class OpcionesAlbumComponent implements OnInit {

  id = 0;
  album: AlbumInfo | null = null;
  nombre = '';
  descripcion = '';
  formato = '';
  /** Ilustraciones disponibles para la portada, sin repetir carta. */
  candidatas: { id: string; arte: string; nombre: string }[] = [];
  readonly formatos = FORMATOS_MAZO;

  constructor(
    private copias: CopiasService,
    private router: Router,
    private ruta: ActivatedRoute,
    private aviso: AvisoService
  ) { }

  ngOnInit(): void {
    this.ruta.paramMap.subscribe(p => {
      this.id = +p.get('id')!;
      this.copias.album(this.id).subscribe(a => {
        this.album = a;
        this.nombre = a.nombre;
        this.descripcion = a.descripcion ?? '';
        this.formato = a.formato ?? 'commander';
      });
      this.copias.copiasDeAlbum(this.id).subscribe(cs => this.copias.conCartas(cs).subscribe(ls => {
        const vistas = new Set<string>();
        this.candidatas = ls.filter(l => !vistas.has(l.carta.id) && vistas.add(l.carta.id)).slice(0, 60).map(l => ({
          id: l.carta.id, nombre: l.carta.name,
          arte: l.carta.image_uris?.art_crop ?? l.carta.card_faces?.[0]?.image_uris?.art_crop
        })).filter(c => c.arte);
      }));
    });
  }

  get volver(): any[] { return this.album?.tipo === 'mazo' ? ['/mazo', this.id] : ['/album', this.id]; }
  get palabra(): string { return this.album?.tipo === 'mazo' ? 'mazo' : this.album?.tipo === 'deseos' ? 'lista' : 'álbum'; }

  guardar(cambios: Partial<AlbumInfo>, mensaje: string): void {
    this.copias.editarAlbum(this.id, cambios).subscribe({
      next: a => { this.album = a; this.aviso.mostrar(mensaje); },
      error: () => this.aviso.mostrar('No se ha podido guardar.')
    });
  }

  guardarNombre(): void {
    const n = this.nombre.trim();
    if (n && n !== this.album?.nombre) { this.guardar({ nombre: n }, `Ahora se llama «${n}»`); }
  }

  guardarDescripcion(): void {
    if (this.descripcion !== (this.album?.descripcion ?? '')) { this.guardar({ descripcion: this.descripcion.trim() }, 'Descripción guardada'); }
  }

  elegirPortada(id: string): void { this.guardar({ portada: id }, 'Portada cambiada'); }

  cambiarTipo(tipo: 'album' | 'deseos'): void {
    this.guardar({ tipo }, tipo === 'deseos' ? 'Ahora es una lista de deseos' : 'Ahora es un álbum');
  }

  cambiarFormato(): void { this.guardar({ formato: this.formato }, 'Formato cambiado'); }

  borrar(): void {
    const n = this.album?.numCartas ?? 0;
    Swal.fire({
      title: `¿Borrar «${this.album?.nombre}»?`,
      text: n ? `Se borrarán también sus ${n} cartas. No se puede deshacer.` : 'No se puede deshacer.',
      showCancelButton: true,
      confirmButtonText: `Borrar ${this.palabra}`,
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.copias.borrarAlbum(this.id).subscribe(() => {
        this.aviso.mostrar(`«${this.album?.nombre}» borrado`);
        this.router.navigate(['/coleccion']);
      });
    });
  }
}
