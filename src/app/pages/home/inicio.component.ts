import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { TinteService } from 'src/app/core/services/local/tinte.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-inicio',
  templateUrl: './inicio.component.html',
  styleUrls: ['./inicio.component.css']
})
export class InicioComponent implements OnInit {

  busquedaCartas = '';
  nombre = '';
  azar: any = null;
  barajando = false;

  constructor(
    private router: Router,
    private http: HttpClient,
    private usuarioService: UsuarioService,
    private tinte: TinteService
  ) { }

  ngOnInit(): void {
    const u = this.usuarioService.usuario;
    this.nombre = u?.nombre || u?.username || '';
    this.otra();
  }

  buscar(): void {
    const q = this.busquedaCartas.trim();
    if (q) { this.router.navigate(['/buscar', 'cards', q]); }
  }

  /** Una carta al azar de Scryfall, sin fichas ni cartas de broma. */
  otra(): void {
    this.barajando = true;
    this.http.get<any>('https://api.scryfall.com/cards/random?q=' + encodeURIComponent('-is:funny -t:token game:paper')).subscribe({
      next: c => {
        this.azar = c;
        this.barajando = false;
        this.tinte.set(this.tinte.deCarta(c));
      },
      error: () => this.barajando = false
    });
  }
}
