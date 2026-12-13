import { Injectable } from '@angular/core';
import { Usuario } from '../../models/usuario';
import { Observable, firstValueFrom } from 'rxjs';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, tap } from 'rxjs/operators';

const CLAVE = 'magic.sesion';

/**
 * Sesión del usuario. La verdad la tiene la cookie HttpOnly del back;
 * aquí solo se guarda una copia para pintar al instante.
 */
@Injectable()
export class UsuarioService {

  private url = '/collector';
  private actual: Usuario | null = null;

  constructor(private http: HttpClient) {
    try { this.actual = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch { this.actual = null; }
  }

  get usuario(): Usuario { return this.actual ?? new Usuario(); }
  get logueado(): boolean { return !!this.actual?.username; }
  get admin(): boolean { return this.actual?.rol === 'admin'; }

  /** Al arrancar: pregunta al back si la cookie sigue viva. */
  comprobarSesion(): Promise<void> {
    return firstValueFrom(this.http.get<{ usuario: Usuario | null }>(`${this.url}/sesion`))
      .then(r => r.usuario ? this.guardarUsuario(r.usuario) : this.olvidar())
      .catch(() => { /* sin back: se queda la copia local */ });
  }

  guardarUsuario(usuario: Usuario): void {
    this.actual = usuario;
    localStorage.setItem(CLAVE, JSON.stringify(usuario));
  }

  olvidar(): void {
    this.actual = null;
    localStorage.removeItem(CLAVE);
  }

  login(username: string, password: string): Observable<Usuario> {
    return this.http.post<any>(`${this.url}/usuarios/login`, { username, password }).pipe(
      map(r => r.usuario as Usuario),
      tap(u => this.guardarUsuario(u))
    );
  }

  /** Entra (o crea la cuenta) con el token de identidad que da Google. */
  loginGoogle(credential: string): Observable<Usuario> {
    return this.http.post<any>(`${this.url}/usuarios/google`, { credential }).pipe(
      map(r => r.usuario as Usuario),
      tap(u => this.guardarUsuario(u))
    );
  }

  /** ID de cliente de Google; vacío si el back no lo tiene configurado. */
  configGoogle(): Observable<string> {
    return this.http.get<{ clientId: string }>(`${this.url}/google/config`).pipe(map(r => r.clientId || ''));
  }

  logout(): Observable<any> {
    return this.http.post(`${this.url}/sesion/salir`, {}).pipe(tap({ next: () => this.olvidar(), error: () => this.olvidar() }));
  }

  create(usuario: Usuario): Observable<Usuario> {
    const { username, password, nombre, email } = usuario;
    return this.http.post<Usuario>(`${this.url}/usuario`, { username, password, nombre, email }).pipe(
      tap(u => this.guardarUsuario(u))
    );
  }

  update(username: string, cambios: Partial<Usuario>): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.url}/usuario/${username}`, cambios).pipe(
      tap(u => { if (u?.username === this.actual?.username) { this.guardarUsuario(u); } })
    );
  }

  getUsuarios(pagina: number): Observable<any> {
    return this.http.get(`${this.url}/usuarios/page/${pagina}`);
  }

  getNumAlbumesUsuario(id: string): Observable<number> {
    return this.http.get<number>(`${this.url}/user/${id}/albums/num`);
  }

  delete(username: string): Observable<any> {
    return this.http.delete(`${this.url}/usuario`, { params: new HttpParams().set('user', username) });
  }
}
