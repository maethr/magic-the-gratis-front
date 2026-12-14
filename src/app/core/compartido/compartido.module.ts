import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PuertaComponent } from '../../layout/components/puerta/puerta.component';
import { PaginadorAlbumesComponent } from '../../layout/paginator/paginador-albumes/paginador-albumes.component';
import { PaginadorAlbumComponent } from '../../layout/paginator/paginador-album/paginador-album.component';
import { PaginadorBuscadorComponent } from '../../layout/paginator/paginador-buscador/paginador-buscador.component';
import { PaginadorUsuariosComponent } from '../../layout/paginator/paginador-usuarios/paginador-usuarios.component';
import { EdicionPipe } from '../../core/pipes/edicion.pipe';
import { SimbolosPipe } from '../../core/pipes/simbolos.pipe';
import { BotonGoogleComponent } from '../../layout/components/boton-google/boton-google.component';
import { CartaMiniComponent } from '../../layout/components/carta-mini/carta-mini.component';
import { TuMesaComponent } from '../../layout/components/tu-mesa/tu-mesa.component';
import { MesaPruebaComponent } from '../../layout/components/mesa-prueba/mesa-prueba.component';
import { BuscadorAvanzadoComponent } from '../../layout/components/buscador-avanzado/buscador-avanzado.component';
import { LaminaDirective } from '../../core/directives/lamina.directive';
import { AutofocoDirective } from '../../core/directives/autofoco.directive';
import { EmblemaComponent } from '../../layout/components/emblema/emblema.component';
import { AbanicoComponent } from '../../layout/components/abanico/abanico.component';

/**
 * Piezas que usan varias páginas (cartas en miniatura, buscador avanzado, mesa de prueba, pipes…).
 * Las páginas son independientes y se cargan al abrirlas: importan este módulo.
 */
@NgModule({
  declarations: [
    PuertaComponent,
    PaginadorAlbumesComponent,
    PaginadorAlbumComponent,
    PaginadorBuscadorComponent,
    PaginadorUsuariosComponent,
    EdicionPipe,
    SimbolosPipe,
    BotonGoogleComponent,
    CartaMiniComponent,
    TuMesaComponent,
    MesaPruebaComponent,
    BuscadorAvanzadoComponent,
    LaminaDirective,
    AutofocoDirective,
    EmblemaComponent,
    AbanicoComponent
  ],
  imports: [CommonModule, FormsModule, RouterModule],
  exports: [
    CommonModule, FormsModule, RouterModule,
    PuertaComponent,
    PaginadorAlbumesComponent,
    PaginadorAlbumComponent,
    PaginadorBuscadorComponent,
    PaginadorUsuariosComponent,
    EdicionPipe,
    SimbolosPipe,
    BotonGoogleComponent,
    CartaMiniComponent,
    TuMesaComponent,
    MesaPruebaComponent,
    BuscadorAvanzadoComponent,
    LaminaDirective,
    AutofocoDirective,
    EmblemaComponent,
    AbanicoComponent
  ]
})
export class CompartidoModule { }
