import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { HttpInterceptorFn } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { UsuarioService } from '../services/data/usuario.service';

/** Rutas privadas: sin sesión, al login con vuelta a donde ibas. */
export const sesionGuard: CanActivateFn = (_route, state) => {
  const usuarios = inject(UsuarioService);
  return usuarios.logueado ? true : inject(Router).createUrlTree(['/login'], { queryParams: { volver: state.url } });
};

export const adminGuard: CanActivateFn = () => {
  const usuarios = inject(UsuarioService);
  return usuarios.admin ? true : inject(Router).createUrlTree(['/']);
};

/** Si el back dice 401, la sesión ha caducado: se olvida y se pide entrar. */
export const sesionInterceptor: HttpInterceptorFn = (req, next) => {
  const usuarios = inject(UsuarioService);
  const router = inject(Router);
  return next(req).pipe(tap({
    error: e => {
      const propio = req.url.startsWith('/collector') && !/\/(sesion|usuarios\/login)/.test(req.url);
      if (e?.status === 401 && propio) {
        usuarios.olvidar();
        router.navigate(['/login'], { queryParams: { volver: router.url } });
      }
    }
  }));
};
