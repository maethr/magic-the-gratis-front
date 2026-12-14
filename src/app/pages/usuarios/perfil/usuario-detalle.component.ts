import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Component, OnInit, ChangeDetectionStrategy, ElementRef, ViewChild } from '@angular/core';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { Usuario } from '../../../core/models/usuario';
import { UsuarioService } from '../../../core/services/data/usuario.service';
import { CopiasService } from 'src/app/core/services/data/copias.service';
import { ScryfallService } from 'src/app/core/services/scryfall/scryfall.service';
import { AvisoService } from 'src/app/core/services/local/aviso.service';
import { PreferenciasService, Preferencias } from 'src/app/core/services/local/preferencias.service';

/** Imagen de la ilustración recortada de una carta, sin pedir antes la carta. */
export const urlAvatar = (id: string | null | undefined) =>
  id ? `https://api.scryfall.com/cards/${id}?format=image&version=art_crop` : null;

import { CompartidoModule } from '../../../core/compartido/compartido.module';

@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-usuario-detalle',
  templateUrl: './usuario-detalle.component.html',
  styleUrls: ['./usuario-detalle.component.css']
})
export class UsuarioDetalleComponent implements OnInit {
  @ViewChild('avatares') avatares!: ElementRef<HTMLDialogElement>;

  usuario: Usuario;
  cifras = { albumes: 0, mazos: 0, deseos: 0, cartas: 0 };
  cargadas = false;

  // Elegir avatar
  textoAvatar = '';
  candidatas: any[] = [];
  buscandoAvatar = false;
  private busqueda$ = new Subject<string>();
  readonly sugerencias = [
    { nombre: 'Planeswalkers', q: 't:planeswalker' },
    { nombre: 'Dragones', q: 't:dragon' },
    { nombre: 'Ángeles', q: 't:angel' },
    { nombre: 'Tierras sin marco', q: 't:land is:fullart' },
    { nombre: 'Leyendas', q: 't:legendary t:creature' },
  ];

  constructor(
    private usuarioService: UsuarioService,
    private copias: CopiasService,
    private scryfall: ScryfallService,
    private aviso: AvisoService,
    public prefs: PreferenciasService,
    private router: Router,
    private http: HttpClient
  ) { }

  get avatar(): string | null { return urlAvatar(this.usuario?.avatar); }
  get p(): Preferencias { return this.prefs.valor; }

  ngOnInit(): void {
    this.usuario = this.usuarioService.usuario;
    this.copias.albumes().subscribe(as => {
      for (const a of as) {
        if (a.tipo === 'mazo') { this.cifras.mazos++; } else if (a.tipo === 'deseos') { this.cifras.deseos++; } else { this.cifras.albumes++; }
        if (a.tipo === 'album') { this.cifras.cartas += a.numCartas ?? 0; }
      }
      this.cargadas = true;
    });
    this.busqueda$.pipe(
      debounceTime(350), distinctUntilChanged(),
      switchMap(q => {
        this.buscandoAvatar = true;
        return this.scryfall.search(`${q} has:art -is:digital`, { unique: 'art', order: 'edhrec' } as any).pipe(catchError(() => of({ data: [] })));
      })
    ).subscribe((r: any) => { this.candidatas = (r.data ?? []).filter((c: any) => c.image_uris?.art_crop).slice(0, 48); this.buscandoAvatar = false; });
  }

  abrirAvatares(): void {
    this.avatares.nativeElement.showModal();
    if (!this.candidatas.length) { this.buscarAvatar(this.sugerencias[0].q); }
  }

  buscarAvatar(q: string): void { if (q.trim()) { this.busqueda$.next(q.trim()); } }

  elegirAvatar(c: any | null): void {
    this.usuarioService.update(this.usuario.username, { avatar: c?.id ?? '' } as any).subscribe({
      next: u => {
        this.usuario = { ...this.usuario, ...u, avatar: c?.id ?? null };
        this.usuarioService.guardarUsuario(this.usuario);
        this.avatares.nativeElement.close();
        this.aviso.mostrar(c ? `Ahora eres ${c.printed_name || c.name}` : 'Avatar quitado');
      },
      error: () => this.aviso.mostrar('No se ha podido guardar el avatar. Inténtalo de nuevo.')
    });
  }

  cambiar<K extends keyof Preferencias>(k: K, v: Preferencias[K]): void {
    this.prefs.cambiar({ [k]: v } as Partial<Preferencias>);
    this.aviso.mostrar('Guardado');
  }

  confirmandoBorrado = false;
  claveBorrado = '';
  errorBorrado = '';
  borrando = false;

  /** Borra la cuenta y todo lo guardado; pide la contraseña (o el usuario en cuentas de Google). */
  borrarCuenta(): void {
    this.borrando = true; this.errorBorrado = '';
    const datos = this.usuario.tieneClave === false ? { confirmacion: this.claveBorrado } : { password: this.claveBorrado };
    this.http.post(`/collector/usuario/${encodeURIComponent(this.usuario.username)}/borrar`, datos).subscribe({
      next: () => { this.usuarioService.olvidar(); this.router.navigate(['/']); this.aviso.mostrar('Tu cuenta y todo lo que guardabas se han borrado.'); },
      error: e => { this.borrando = false; this.errorBorrado = e?.error?.mensaje ?? 'No se ha podido borrar la cuenta. Inténtalo de nuevo.'; }
    });
  }

  salir(): void {
    this.usuarioService.logout().subscribe({ complete: () => { this.router.navigate(['/']); this.aviso.mostrar('Sesión cerrada. Hasta pronto.'); }, error: () => this.router.navigate(['/']) });
  }

  restablecer(): void { this.prefs.restablecer(); this.aviso.mostrar('Ajustes restablecidos'); }
}
