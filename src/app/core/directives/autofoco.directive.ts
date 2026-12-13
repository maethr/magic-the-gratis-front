import { AfterViewInit, Directive, ElementRef } from '@angular/core';

/** Pone el foco en el campo en cuanto aparece (p. ej. al abrir la nota de una carta). */
@Directive({ standalone: false, selector: '[appAutofoco]' })
export class AutofocoDirective implements AfterViewInit {
  constructor(private el: ElementRef<HTMLInputElement>) { }
  ngAfterViewInit(): void { queueMicrotask(() => { this.el.nativeElement.focus(); this.el.nativeElement.select?.(); }); }
}
