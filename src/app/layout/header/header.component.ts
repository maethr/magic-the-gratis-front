import { DoCheck, ChangeDetectionStrategy } from '@angular/core';
import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { UsuarioService } from 'src/app/core/services/data/usuario.service';
import Swal from 'sweetalert2';


@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements DoCheck{

  constructor(
    public usuarioService:UsuarioService,
    private router:Router
  ){}

  logueado:boolean = false;
  admin:boolean = false;

  ngDoCheck(){
    this.logueado = sessionStorage.getItem("usuariologueado")?true:false;
    this.admin = (this.usuarioService.usuario.rol == "admin");
  }

  logOut2(){
    sessionStorage.clear();
    this.router.navigate(['/usuarios/login'])
  }

  logOut(): void {
    Swal.fire({
      title: '¿Cerrar la sesión?',
      text: 'Tus álbumes se quedan guardados.',
      showCancelButton: true,
      confirmButtonText: 'Cerrar sesión',
      cancelButtonText: 'Seguir aquí',
      reverseButtons: true
    }).then((result) => {
      if (result.isConfirmed) {
        this.usuarioService.logout();
        this.router.navigate(['/login']);
      }
    });
  }

}
