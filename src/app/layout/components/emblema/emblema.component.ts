import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

/** Emblema de Magic the Gratis: las cinco manas en pentágono alrededor de un anillo. */
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-emblema',
  template: `
    <svg [attr.width]="tam" [attr.height]="tam" viewBox="0 0 64 64" aria-hidden="true" class="emblema">
      <circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1"/>
      <path d="M32 11 L52 25.5 L44.3 49 L19.7 49 L12 25.5 Z" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="1"/>
      <circle cx="32" cy="32" r="5" fill="var(--t1)" class="emblema__nucleo"/>
      <circle cx="32" cy="11" r="5.2" fill="var(--mana-w)"/>
      <circle cx="52" cy="25.5" r="5.2" fill="var(--mana-u)"/>
      <circle cx="44.3" cy="49" r="5.2" fill="var(--mana-b)"/>
      <circle cx="19.7" cy="49" r="5.2" fill="var(--mana-r)"/>
      <circle cx="12" cy="25.5" r="5.2" fill="var(--mana-g)"/>
    </svg>`,
  styles: [`
    :host { display: inline-grid; color: var(--pergamino); }
    .emblema__nucleo { transition: fill 1.4s; }
  `]
})
export class EmblemaComponent {
  @Input() tam = 40;
}
