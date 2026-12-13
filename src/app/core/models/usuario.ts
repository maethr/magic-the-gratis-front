
export class Usuario {

  username: string;
  email: string;
  nombre: string;
  password: string;
  createAt: string;
  rol: string;
  /** Id de Scryfall de la carta que hace de avatar. */
  avatar?: string | null;
  preferencias?: string | null;
  /** false si la cuenta entra con Google y aún no tiene contraseña propia. */
  tieneClave?: boolean;
  conGoogle?: boolean;

}
