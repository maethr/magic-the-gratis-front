import { ActivatedRoute, Router } from '@angular/router';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import Swal from 'sweetalert2';
import { CardFace, Carta } from 'src/app/core/models/carta';
import { ColeccionService } from 'src/app/core/services/data/coleccion.service';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import { AlbumService } from 'src/app/core/services/data/album.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { PuertaService } from 'src/app/core/services/local/puerta.service';

const RAREZAS: Record<string, string> = {
  common: 'Común', uncommon: 'Infrecuente', rare: 'Rara', mythic: 'Mítica', special: 'Especial', bonus: 'Extra',
};

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-carta',
  templateUrl: './carta.component.html',
  styleUrls: ['./carta.component.css']
})
export class CartaComponent implements OnInit, OnDestroy {

  id_carta: number;
  scryfall_id: string;
  carta_en_album = false;

  carta: any;
  cara = 0;
  albumes: { id: string; nombre: string }[] = [];
  menuAbierto = false;
  guardando = false;
  fallo = false;

  @ViewChild('zoom') zoom: ElementRef<HTMLDialogElement>;
  @ViewChild('guardar') guardar: ElementRef<HTMLElement>;

  constructor(
    private albumesService: ColeccionService,
    private albumService: AlbumService,
    private usuarioService: UsuarioService,
    private activatedRoute: ActivatedRoute,
    private scryfallService: ScryfallService,
    private tinte: TinteService,
    private aviso: AvisoService,
    private location: Location,
    private puerta: PuertaService,
    private router: Router
  ) {
    // La carta llega en el estado de la navegación desde la rejilla: así se pinta al instante
    // y la transición la hace volar desde su sitio.
    const nav = (router as any).currentNavigation?.() ?? (router as any).getCurrentNavigation?.();
    this.previa = nav?.extras?.state?.carta ?? history.state?.carta;
  }

  private previa: any;

  ngOnInit(): void {
    this.activatedRoute.paramMap.subscribe(params => {
      this.id_carta = parseInt(params.get('id'));
      this.scryfall_id = params.get('scid');
      this.carta_en_album = !!this.id_carta;
      this.cara = 0;
      this.obtenerCarta();
      if (this.usuarioService.logueado && this.puerta.tomar(this.scryfall_id) === 'guardar') {
        this.menuAbierto = true;
        this.aviso.mostrar('Sesión iniciada. Elige dónde guardarla.');
        setTimeout(() => this.guardar?.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' }), 450);
      }
    });
    this.obtenerAlbumes();
  }

  nuevoAlbum = '';

  /** Visitantes: la puerta. Con sesión: el menú de álbumes. */
  abrirGuardar(): void {
    if (!this.usuarioService.logueado) {
      this.puerta.abrir({ carta: this.carta, accion: 'guardar', volver: this.router.url });
      return;
    }
    this.menuAbierto = !this.menuAbierto;
  }

  /** Crea un álbum desde el propio menú y guarda la carta en él. */
  crearYGuardar(): void {
    const nombre = this.nuevoAlbum.trim() || 'Mi colección';
    this.guardando = true;
    this.albumesService.createAlbum(nombre, this.usuarioService.usuario.username).subscribe({
      next: album => {
        const a = { id: String(album.id), nombre: album.nombre };
        this.albumes = [...this.albumes, a];
        this.nuevoAlbum = '';
        this.guardarEn(a);
      },
      error: () => {
        this.guardando = false;
        this.aviso.mostrar('No se ha podido crear el álbum. Inténtalo de nuevo.');
      }
    });
  }

  ngOnDestroy(): void {
    this.tinte.reset();
  }

  /** Cartas transformables: cada cara tiene su propia imagen. */
  get dobleCara(): boolean {
    return !!this.carta?.card_faces?.[1]?.image_uris && !this.carta?.image_uris;
  }

  get caraActual(): any {
    return this.dobleCara ? this.carta.card_faces[this.cara] : this.carta;
  }

  /** Bloques de texto: uno por cara en cartas partidas o aventuras, uno solo en el resto. */
  get bloques(): CardFace[] {
    if (!this.carta) { return []; }
    if (this.dobleCara) { return [this.carta.card_faces[this.cara]]; }
    return this.carta.card_faces?.length ? this.carta.card_faces : [this.carta];
  }

  imagen(indice: number, tam: 'large' | 'png' = 'large'): string {
    if (this.dobleCara) { return this.carta.card_faces[indice].image_uris[tam]; }
    return this.carta?.image_uris?.[tam] ?? this.carta?.card_faces?.[0]?.image_uris?.[tam];
  }

  /** Ilustración sin marco de la cara visible, para el aura del fondo. */
  get arte(): string | undefined {
    const caras = this.carta?.card_faces;
    return (this.dobleCara ? caras[this.cara]?.image_uris?.art_crop : null)
      ?? this.carta?.image_uris?.art_crop ?? caras?.[0]?.image_uris?.art_crop;
  }

  get rareza(): string {
    return RAREZAS[this.carta?.rarity] ?? this.carta?.rarity;
  }

  /** Texto de reglas en párrafos, con el texto recordatorio en cursiva como en la carta impresa. */
  reglas(texto?: string): string {
    if (!texto) { return ''; }
    return texto
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .split('\n')
      .map(p => `<p>${p.replace(/\(([^)]*)\)/g, '<i>($1)</i>')}</p>`)
      .join('');
  }

  voltear(): void {
    this.cara = this.cara ? 0 : 1;
    this.tinte.set(this.tinte.deCarta(this.caraActual.colors?.length ? this.caraActual : this.carta));
  }

  ampliar(): void {
    this.zoom?.nativeElement.showModal();
  }

  volver(): void {
    this.location.back();
  }

  obtenerCarta(): void {
    this.fallo = false;
    const previa = this.previa;
    this.previa = null;
    if (previa?.id === this.scryfall_id && (previa.image_uris || previa.card_faces) && previa.rarity) {
      this.carta = previa;
      this.tinte.set(this.tinte.deCarta(previa));
      return;
    }
    this.scryfallService.getCard(this.scryfall_id).subscribe({
      next: response => {
        this.carta = response as Carta;
        this.tinte.set(this.tinte.deCarta(this.carta));
      },
      error: () => this.fallo = true
    });
  }

  obtenerAlbumes(): void {
    const usuario = this.usuarioService.usuario;
    if (!this.usuarioService.logueado) { return; }
    this.albumesService.getAllAlbumes(usuario.username).subscribe(response => {
      this.albumes = (response as any[]).map(a => ({ id: a.id, nombre: a.nombre }));
    });
  }

  guardarEn(album: { id: string; nombre: string }): void {
    this.guardando = true;
    this.albumService.putCartaInAlbum(this.carta.id, +album.id).subscribe({
      next: () => {
        this.guardando = false;
        this.menuAbierto = false;
        this.aviso.mostrar(`Guardada en «${album.nombre}»`);
      },
      error: () => {
        this.guardando = false;
        this.aviso.mostrar('No se ha podido guardar. Inténtalo de nuevo.');
      }
    });
  }

  borrarCarta(): void {
    Swal.fire({
      title: '¿Quitar esta carta del álbum?',
      text: `${this.carta.name} saldrá del álbum. Puedes volver a guardarla cuando quieras.`,
      showCancelButton: true,
      confirmButtonText: 'Quitar del álbum',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(result => {
      if (result.isConfirmed) {
        this.albumService.deleteCarta(this.id_carta).subscribe(() => {
          this.aviso.mostrar(`${this.carta.name} ya no está en el álbum`);
          this.location.back();
        });
      }
    });
  }

  @HostListener('document:click', ['$event'])
  cerrarMenu(e: MouseEvent): void {
    if (this.menuAbierto && !this.guardar?.nativeElement.contains(e.target as Node)) {
      this.menuAbierto = false;
    }
  }

  @HostListener('document:keydown.escape')
  escape(): void {
    this.menuAbierto = false;
  }
}
