import { provideZoneChangeDetection } from '@angular/core';
import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './app/app.module';

// La app se escribió con detección de cambios basada en zone.js;
// desde Angular 21 hay que pedirla de forma explícita.
platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
}).catch(err => console.error(err));
