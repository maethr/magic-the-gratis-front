import { BrowserModule } from '@angular/platform-browser';
import { APP_INITIALIZER, LOCALE_ID, NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { sesionGuard, adminGuard, sesionInterceptor } from './core/guards/sesion.guard';
import { scryfallInterceptor } from './core/services/scryfall/intermediario.interceptor';
import { registerLocaleData } from '@angular/common';
import localeES from '@angular/common/locales/es';

import { AppComponent } from './app.component';
import { CompartidoModule } from './core/compartido/compartido.module';
import { HeaderComponent } from './layout/header/header.component';
import { FooterComponent } from './layout/footer/footer.component';
import { InicioComponent } from './pages/home/inicio.component';

import { UsuarioService } from './core/services/data/usuario.service';
import { EdicionService } from './core/services/scryfall/edicion.service';

import { ScryfallService } from './core/services/scryfall/scryfall.service';
import { SimbolosService } from './core/services/scryfall/simbolos.service';


registerLocaleData(localeES, 'es');

const routes: Routes = [
  { path: '', component: InicioComponent, title: 'Magic the Gratis' },
  { path: 'inicio', redirectTo: '', pathMatch: 'full' },
  { path: 'home', redirectTo: '', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent), title: 'Entrar · Magic the Gratis' },
  { path: 'crearCuenta', loadComponent: () => import('./pages/usuarios/crear-perfil/crear-perfil.component').then(m => m.CrearPerfilComponent), title: 'Crear cuenta · Magic the Gratis' },
  { path: 'mazos', loadComponent: () => import('./pages/mazos/mazos.component').then(m => m.MazosComponent), title: 'Mazos · Magic the Gratis' },
  { path: 'imprimir', pathMatch: 'full', loadComponent: () => import('./pages/imprimir-centro/imprimir-centro.component').then(m => m.ImprimirCentroComponent), title: 'Imprimir proxies · Magic the Gratis' },
  { path: 'imprimir/cola', loadComponent: () => import('./pages/imprimir/imprimir.component').then(m => m.ImprimirComponent), data: { cola: true }, title: 'Imprimir tu cola · Magic the Gratis' },
  { path: 'jugar', loadComponent: () => import('./pages/jugar/jugar.component').then(m => m.JugarComponent), title: 'Jugar · Magic the Gratis' },
  { path: 'mazos-populares', loadComponent: () => import('./pages/populares/populares.component').then(m => m.PopularesComponent), title: 'Mazos populares · Magic the Gratis' },
  { path: 'mazos-populares/:id', loadComponent: () => import('./pages/populares/mazo-popular.component').then(m => m.MazoPopularComponent) },
  { path: 'ediciones', loadComponent: () => import('./pages/ediciones/ediciones.component').then(m => m.EdicionesComponent), title: 'Ediciones · Magic the Gratis' },
  { path: 'buscar', loadComponent: () => import('./pages/buscador/buscador.component').then(m => m.BuscadorComponent) },
  { path: 'buscar/:tipo/:txt', loadComponent: () => import('./pages/buscador/buscador.component').then(m => m.BuscadorComponent) },
  { path: 'buscar/:tipo/:txt/:page', loadComponent: () => import('./pages/buscador/buscador.component').then(m => m.BuscadorComponent) },
  { path: 'carta/:scid/:id', loadComponent: () => import('./pages/carta/carta.component').then(m => m.CartaComponent), canActivate: [sesionGuard] },
  { path: 'carta/:scid', loadComponent: () => import('./pages/carta/carta.component').then(m => m.CartaComponent) },
  { path: 'perfil', loadComponent: () => import('./pages/usuarios/perfil/usuario-detalle.component').then(m => m.UsuarioDetalleComponent), canActivate: [sesionGuard] },
  { path: 'editarPerfil', loadComponent: () => import('./pages/usuarios/editar-perfil/editar-perfil.component').then(m => m.EditarPerfilComponent), canActivate: [sesionGuard] },
  { path: 'coleccion', loadComponent: () => import('./pages/coleccion/coleccion.component').then(m => m.ColeccionComponent), canActivate: [sesionGuard] },
  { path: 'coleccion/:page', loadComponent: () => import('./pages/coleccion/coleccion.component').then(m => m.ColeccionComponent), canActivate: [sesionGuard] },
  { path: 'album/:id', loadComponent: () => import('./pages/album/album.component').then(m => m.AlbumComponent), canActivate: [sesionGuard] },
  { path: 'album/:id/page/:page', loadComponent: () => import('./pages/album/album.component').then(m => m.AlbumComponent), canActivate: [sesionGuard] },
  { path: 'album/:id/config', loadComponent: () => import('./pages/opciones-album/opciones-album.component').then(m => m.OpcionesAlbumComponent), canActivate: [sesionGuard] },
  { path: 'mazo/:id', loadComponent: () => import('./pages/mazo/mazo.component').then(m => m.MazoComponent), canActivate: [sesionGuard] },
  { path: 'importar', loadComponent: () => import('./pages/importar/importar.component').then(m => m.ImportarComponent), canActivate: [sesionGuard] },
  { path: 'progreso', loadComponent: () => import('./pages/progreso/progreso.component').then(m => m.ProgresoComponent), canActivate: [sesionGuard] },
  { path: 'p/:enlace', loadComponent: () => import('./pages/publico/publico.component').then(m => m.PublicoComponent) },
  { path: 'partida', loadComponent: () => import('./pages/partida/partida.component').then(m => m.PartidaComponent), title: 'A jugar · Magic the Gratis' },
  { path: 'escanear', loadComponent: () => import('./pages/escanear/escanear.component').then(m => m.EscanearComponent), canActivate: [sesionGuard], title: 'Añadir con la cámara · Magic the Gratis' },
  { path: 'comparar', loadComponent: () => import('./pages/comparar/comparar.component').then(m => m.CompararComponent), title: 'Comparar · Magic the Gratis' },
  { path: 'poster/:sid', loadComponent: () => import('./pages/poster/poster.component').then(m => m.PosterComponent), title: 'Póster · Magic the Gratis' },
  { path: 'imprimir/carta/:sid', loadComponent: () => import('./pages/imprimir/imprimir.component').then(m => m.ImprimirComponent), title: 'Imprimir · Magic the Gratis' },
  { path: 'imprimir/popular/:aid', loadComponent: () => import('./pages/imprimir/imprimir.component').then(m => m.ImprimirComponent), title: 'Imprimir · Magic the Gratis' },
  { path: 'imprimir/:id', loadComponent: () => import('./pages/imprimir/imprimir.component').then(m => m.ImprimirComponent), canActivate: [sesionGuard], title: 'Imprimir · Magic the Gratis' },
  { path: 'usuarios', loadComponent: () => import('./pages/usuarios/listado-usuarios/usuarios.component').then(m => m.UsuariosComponent), canActivate: [sesionGuard, adminGuard] },
  { path: 'usuarios/page/:page', loadComponent: () => import('./pages/usuarios/listado-usuarios/usuarios.component').then(m => m.UsuariosComponent), canActivate: [sesionGuard, adminGuard] },
  { path: 'buscarUsuarios', loadComponent: () => import('./pages/usuarios/buscador-usuarios/buscador-usuarios.component').then(m => m.BuscadorUsuariosComponent), canActivate: [sesionGuard, adminGuard] },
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
  ],
  imports: [
    BrowserModule,
    CompartidoModule,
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
