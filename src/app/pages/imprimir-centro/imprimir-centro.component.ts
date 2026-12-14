import { ChangeDetectionStrategy, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { ScryfallService } from '../../core/services/scryfall/scryfall.service';
import { EnCola } from '../../core/services/local/cola.service';
import { CompartidoModule } from '../../core/compartido/compartido.module';
import { ColaService } from '../../core/services/local/cola.service';
import { MisMazosService, MiMazo } from '../../core/services/data/mis-mazos.service';
import { UsuarioService } from '../../core/services/data/usuario.service';

/** Imprimir: tu cola de cartas sueltas y tus mazos, todo a un clic de la hoja A4. */
@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-imprimir-centro',
  templateUrl: './imprimir-centro.component.html',
  styleUrls: ['../mazos/centro.css', './imprimir-centro.component.css']
})
export class ImprimirCentroComponent implements OnInit {
  mazos: MiMazo[] = [];
  arte = MisMazosService.arte;

  @ViewChild('edDlg') edDlg!: ElementRef<HTMLDialogElement>;
  /** Entrada de la cola cuya edición se está eligiendo, y las impresiones de esa carta. */
  eligiendo: EnCola | null = null;
  impresiones: any[] = [];
  cargandoEd = false;

  constructor(public cola: ColaService, private misMazos: MisMazosService, public usuarios: UsuarioService, private scryfall: ScryfallService) { }

  ediciones(c: EnCola): void {
    this.eligiendo = c; this.impresiones = []; this.cargandoEd = true;
    this.edDlg.nativeElement.showModal();
    const q = c.oracle ? `oracleid:${c.oracle}` : `!"${c.nombre.replace(/"/g, '')}"`;
    this.scryfall.search(q, { unique: 'prints', order: 'released', include_extras: 'true' } as any).subscribe({
      next: r => { this.impresiones = (r.data ?? []).filter((x: any) => x.image_uris || x.card_faces?.[0]?.image_uris).slice(0, 120); this.cargandoEd = false; },
      error: () => this.cargandoEd = false
    });
  }

  img(x: any): string { return x.image_uris?.small ?? x.card_faces?.[0]?.image_uris?.small ?? ''; }

  /** Cambia la entrada a esta impresión. */
  usar(x: any): void { if (this.eligiendo) { this.cola.cambiarEdicion(this.eligiendo.id, x); } this.edDlg.nativeElement.close(); }
  /** Suma una copia de esta impresión sin tocar la que ya estaba. */
  sumar(x: any): void { this.cola.anadir(x); this.edDlg.nativeElement.close(); }

  ngOnInit(): void { this.misMazos.lista().subscribe(l => this.mazos = l.filter(m => m.cartas)); }

  hojas(n: number): number { return Math.ceil(n / 9); }

  vaciar(): void { if (confirm('¿Vaciar la cola de impresión?')) { this.cola.vaciar(); } }
}
