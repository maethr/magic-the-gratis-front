import { Component, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { TinteService } from './core/services/local/tinte.service';
import { AvisoService } from './core/services/local/aviso.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-root',
  template: `
    <div class="app">
      <div class="eter" aria-hidden="true"></div>
      <a class="solo-lector" href="#contenido">Saltar al contenido</a>
      <app-header></app-header>
      <main class="lienzo" id="contenido">
        <router-outlet></router-outlet>
        <app-pie *ngIf="navegado"></app-pie>
      </main>
      <app-puerta></app-puerta>
      <div class="aviso" *ngIf="aviso.mensaje" role="status">
        <span>{{ aviso.mensaje }}</span>
        <button *ngIf="aviso.accion" type="button" class="aviso__accion" (click)="aviso.pulsar()">{{ aviso.accion.texto }}</button>
      </div>

    </div>`
})
export class AppComponent {
  /** El pie sale tras la primera navegación: así no aparece arriba y salta cuando llega la página. */
  navegado = false;

  constructor(router: Router, tinte: TinteService, public aviso: AvisoService) {
    // Fuera de la ficha de una carta, el éter vuelve al tinte neutro.
    router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: NavigationEnd) => {
      this.navegado = true;
      if (!e.urlAfterRedirects.startsWith('/carta')) {
        tinte.reset();
      }
    });
  }
}
