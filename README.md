## Magic the Gratis · Front-end

Front-end de Album Collector en **Angular 22** (TypeScript 6, Angular Material 22, ng-gallery 12, SweetAlert2 11).

### Requisitos

- Node.js 22.22 o superior (también vale 24 o 26).
- El back-end en marcha (por defecto en `http://localhost:8091`).

### Desarrollo

```
npm install
npm start
```

`npm start` levanta `ng serve` en `http://localhost:4200` y reenvía `/collector` y `/mtgdb` al back-end con `proxy.conf.json`. Las llamadas a la API usan rutas relativas, así que en producción hay que servir el front y el back bajo el mismo origen (o con un proxy delante).

### Producción

```
npm run build
```

El resultado queda en `dist/album-collector-app/browser`.

### Notas de la actualización a Angular 22 (2026)

- Los componentes siguen declarados en `AppModule` (`standalone: false`).
- Angular 22 usa OnPush por defecto: todos los componentes llevan `changeDetection: ChangeDetectionStrategy.Eager` para mantener el comportamiento original.
- La detección de cambios con zone.js se activa en `src/main.ts` (`provideZoneChangeDetection`).
- Se quitaron tslint, Protractor y Karma, que ya no existen en el CLI actual.

## Copyright

Copyright 2021, Miguel Bautista Pérez y Alonso Viñé Barrancos

Todos los derechos reservados
