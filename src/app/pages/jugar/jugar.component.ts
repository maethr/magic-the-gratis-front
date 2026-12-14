import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CompartidoModule } from '../../core/compartido/compartido.module';
import { MisMazosService, MiMazo } from '../../core/services/data/mis-mazos.service';
import { CopiasService } from '../../core/services/data/copias.service';
import { UsuarioService } from '../../core/services/data/usuario.service';
import { AvisoService } from '../../core/services/local/aviso.service';

/** Jugar: el marcador de la partida en la mesa y la mesa de prueba para robar manos de tus mazos. */
@Component({
  standalone: true,
  imports: [CompartidoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-jugar',
  templateUrl: './jugar.component.html',
  styleUrls: ['../mazos/centro.css', './jugar.component.css']
})
export class JugarComponent implements OnInit {
  @ViewChild('mesaDlg') mesaDlg!: ElementRef<HTMLDialogElement>;
  mazos: MiMazo[] = [];
  arte = MisMazosService.arte;
  abriendo: number | null = null;
  mesa: { cartas: any[]; comandantes: any[]; vidas: number } | null = null;

  constructor(private misMazos: MisMazosService, private copias: CopiasService, public usuarios: UsuarioService,
              private ruta: ActivatedRoute, private aviso: AvisoService, private cd: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.misMazos.lista().subscribe(l => {
      this.mazos = l.filter(m => m.cartas);
      const pedido = +(this.ruta.snapshot.queryParamMap.get('mazo') ?? 0);
      const m = this.mazos.find(x => x.album.id === pedido);
      if (m) { this.probar(m); }
    });
  }

  probar(m: MiMazo): void {
    this.abriendo = m.album.id;
    this.copias.copiasDeAlbum(m.album.id).subscribe({
      next: cs => this.copias.conCartas(cs).subscribe(ls => {
        const zona = (z: string) => ls.filter(l => (l.copia.zona ?? 'principal') === z);
        const comandantes = zona('comandante').map(l => l.carta);
        this.mesa = {
          cartas: zona('principal').flatMap(l => Array.from({ length: l.copia.cantidad }, () => l.carta)),
          comandantes, vidas: comandantes.length || m.album.formato === 'commander' ? 40 : 20
        };
        this.abriendo = null;
        this.cd.detectChanges();
        const d = this.mesaDlg.nativeElement;
        d.addEventListener('close', () => this.mesa = null, { once: true });
        d.showModal();
      }),
      error: () => { this.abriendo = null; this.aviso.mostrar('No se ha podido abrir el mazo.'); }
    });
  }
}
