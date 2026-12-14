import { BrowserModule } from '@angular/platform-browser';
import { APP_INITIALIZER, LOCALE_ID, NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { sesionGuard, adminGuard, sesionInterceptor } from './core/guards/sesion.guard';
import { scryfallInterceptor } from './core/services/scryfall/intermediario.interceptor';
import { PuertaComponent } from './layout/components/puerta/puerta.component';
import { registerLocaleData } from '@angular/common';
import localeES from '@angular/common/locales/es';

import { AppComponent } from './app.component';
import { HeaderComponent } from './layout/header/header.component';
import { FooterComponent } from './layout/footer/footer.component';
import { InicioComponent } from './pages/home/inicio.component';
import { UsuariosComponent } from './pages/usuarios/listado-usuarios/usuarios.component';
import { UsuarioDetalleComponent } from './pages/usuarios/perfil/usuario-detalle.component';
import { CrearPerfilComponent } from './pages/usuarios/crear-perfil/crear-perfil.component';
import { EditarPerfilComponent } from './pages/usuarios/editar-perfil/editar-perfil.component';
import { LoginComponent } from './pages/login/login.component';
import { BuscadorComponent } from './pages/buscador/buscador.component';
import { BuscadorUsuariosComponent } from './pages/usuarios/buscador-usuarios/buscador-usuarios.component';
import { CartaComponent } from './pages/carta/carta.component';
import { ColeccionComponent } from './pages/coleccion/coleccion.component';
import { OpcionesAlbumComponent } from './pages/opciones-album/opciones-album.component';

import { UsuarioService } from './core/services/data/usuario.service';
import { AlbumComponent } from './pages/album/album.component';
import { EdicionService } from './core/services/scryfall/edicion.service';

import { PaginadorAlbumesComponent } from './layout/paginator/paginador-albumes/paginador-albumes.component';
import { PaginadorAlbumComponent } from './layout/paginator/paginador-album/paginador-album.component';
import { PaginadorBuscadorComponent } from './layout/paginator/paginador-buscador/paginador-buscador.component';
import { PaginadorUsuariosComponent } from './layout/paginator/paginador-usuarios/paginador-usuarios.component';
import { ScryfallService } from './core/services/scryfall/scryfall.service';
import { EdicionPipe } from './core/pipes/edicion.pipe';
import { SimbolosPipe } from './core/pipes/simbolos.pipe';
import { SimbolosService } from './core/services/scryfall/simbolos.service';
import { BotonGoogleComponent } from './layout/components/boton-google/boton-google.component';
import { PopularesComponent } from './pages/populares/populares.component';
import { MazoPopularComponent } from './pages/populares/mazo-popular.component';
import { EdicionesComponent } from './pages/ediciones/ediciones.component';
import { PosterComponent } from './pages/poster/poster.component';
import { ImprimirComponent } from './pages/imprimir/imprimir.component';
import { CartaMiniComponent } from './layout/components/carta-mini/carta-mini.component';
import { TuMesaComponent } from './layout/components/tu-mesa/tu-mesa.component';
import { PartidaComponent } from './pages/partida/partida.component';
import { EscanearComponent } from './pages/escanear/escanear.component';
import { CompararComponent } from './pages/comparar/comparar.component';
import { MesaPruebaComponent } from './layout/components/mesa-prueba/mesa-prueba.component';
import { BuscadorAvanzadoComponent } from './layout/components/buscador-avanzado/buscador-avanzado.component';
import { LaminaDirective } from './core/directives/lamina.directive';
import { AutofocoDirective } from './core/directives/autofoco.directive';
import { EmblemaComponent } from './layout/components/emblema/emblema.component';
import { ImportarComponent } from './pages/importar/importar.component';
import { PublicoComponent } from './pages/publico/publico.component';
import { ProgresoComponent } from './pages/progreso/progreso.component';
import { MazoComponent } from './pages/mazo/mazo.component';
import { AbanicoComponent } from './layout/components/abanico/abanico.component';


registerLocaleData(localeES, 'es');

const routes: Routes = [
  { path: '', component: InicioComponent, title: 'Magic the Gratis' },
  { path: 'inicio', redirectTo: '', pathMatch: 'full' },
  { path: 'home', redirectTo: '', pathMatch: 'full' },
  { path: 'login', component: LoginComponent, title: 'Entrar · Magic the Gratis' },
  { path: 'crearCuenta', component: CrearPerfilComponent, title: 'Crear cuenta · Magic the Gratis' },
  { path: 'mazos-populares', component: PopularesComponent, title: 'Mazos populares · Magic the Gratis' },
  { path: 'mazos-populares/:id', component: MazoPopularComponent },
  { path: 'ediciones', component: EdicionesComponent, title: 'Ediciones · Magic the Gratis' },
  { path: 'buscar', component: BuscadorComponent },
  { path: 'buscar/:tipo/:txt', component: BuscadorComponent },
  { path: 'buscar/:tipo/:txt/:page', component: BuscadorComponent },
  { path: 'carta/:scid/:id', component: CartaComponent, canActivate: [sesionGuard] },
  { path: 'carta/:scid', component: CartaComponent },
  { path: 'perfil', component: UsuarioDetalleComponent, canActivate: [sesionGuard] },
  { path: 'editarPerfil', component: EditarPerfilComponent, canActivate: [sesionGuard] },
  { path: 'coleccion', component: ColeccionComponent, canActivate: [sesionGuard] },
  { path: 'coleccion/:page', component: ColeccionComponent, canActivate: [sesionGuard] },
  { path: 'album/:id', component: AlbumComponent, canActivate: [sesionGuard] },
  { path: 'album/:id/page/:page', component: AlbumComponent, canActivate: [sesionGuard] },
  { path: 'album/:id/config', component: OpcionesAlbumComponent, canActivate: [sesionGuard] },
  { path: 'mazo/:id', component: MazoComponent, canActivate: [sesionGuard] },
  { path: 'importar', component: ImportarComponent, canActivate: [sesionGuard] },
  { path: 'progreso', component: ProgresoComponent, canActivate: [sesionGuard] },
  { path: 'p/:enlace', component: PublicoComponent },
  { path: 'partida', component: PartidaComponent, title: 'A jugar · Magic the Gratis' },
  { path: 'escanear', component: EscanearComponent, canActivate: [sesionGuard], title: 'Añadir con la cámara · Magic the Gratis' },
  { path: 'comparar', component: CompararComponent, title: 'Comparar · Magic the Gratis' },
  { path: 'poster/:sid', component: PosterComponent, title: 'Póster · Magic the Gratis' },
  { path: 'imprimir/carta/:sid', component: ImprimirComponent, title: 'Imprimir · Magic the Gratis' },
  { path: 'imprimir/popular/:aid', component: ImprimirComponent, title: 'Imprimir · Magic the Gratis' },
  { path: 'imprimir/:id', component: ImprimirComponent, canActivate: [sesionGuard], title: 'Imprimir · Magic the Gratis' },
  { path: 'usuarios', component: UsuariosComponent, canActivate: [sesionGuard, adminGuard] },
  { path: 'usuarios/page/:page', component: UsuariosComponent, canActivate: [sesionGuard, adminGuard] },
  { path: 'buscarUsuarios', component: BuscadorUsuariosComponent, canActivate: [sesionGuard, adminGuard] },
  { path: '**', redirectTo: '' }
]

/**
 * Función que se ejecuta al inicio de la aplicación.
 * @params Servicios que se inicializan en el inicio de la aplicación.
 * @returns Función que devuelve una promesa. Esta promesa se resulve al inicio de la
 *  aplicación. Por ahora solo hace falta inicializar el servicio de simbolos.
 */
export function initializeApp(simbolosService: SimbolosService, usuarios: UsuarioService): Function {
  return () => Promise.all([simbolosService.initialize(), usuarios.comprobarSesion()]);
}

@NgModule({
  declarations: [
    AppComponent,
    HeaderComponent,
    FooterComponent,
    InicioComponent,

    UsuariosComponent,
    UsuarioDetalleComponent,
    EditarPerfilComponent,
    CrearPerfilComponent,
    LoginComponent,
    ColeccionComponent,
    AlbumComponent,
    BuscadorComponent,
    OpcionesAlbumComponent,
    MazoComponent,
    ImportarComponent,
    PublicoComponent,
    ProgresoComponent,

    PaginadorAlbumesComponent,
    PaginadorAlbumComponent,
    PaginadorBuscadorComponent,
    PaginadorUsuariosComponent,
    BuscadorUsuariosComponent,
    CartaComponent,
    EdicionPipe,
    SimbolosPipe,
    CartaMiniComponent,
    TuMesaComponent,
    MesaPruebaComponent,
    CompararComponent,
    EscanearComponent,
    PartidaComponent,
    ImprimirComponent,
    PosterComponent,
    EdicionesComponent,
    PopularesComponent,
    MazoPopularComponent,
    BotonGoogleComponent,
    BuscadorAvanzadoComponent,
    LaminaDirective,
    AutofocoDirective,
    EmblemaComponent,
    AbanicoComponent,
    PuertaComponent
  ],
  imports: [
    BrowserModule,
    RouterModule.forRoot(routes, { enableViewTransitions: true, scrollPositionRestoration: 'top' }),
    FormsModule
  ],
  providers: [
    provideHttpClient(withInterceptors([sesionInterceptor, scryfallInterceptor])),
    UsuarioService,
    EdicionService,
    ScryfallService,

    {
      provide: APP_INITIALIZER,
      useFactory: initializeApp,
      deps: [SimbolosService, UsuarioService],
      multi: true,
      /* Esto hace que el inicio de la app demore hasta que se ejecute todo lo que hay
         la función initializaApp, que tiene que devolver una función que devuelva una promesa
         Esto demora el inicio de la app, pero permite que desde el principio esté cargada
         la información de la simbología. */
    },
    { provide: LOCALE_ID, useValue: 'es' }
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
