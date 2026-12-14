/** Páginas públicas que se revisan en cada ciclo. */
export const PAGINAS = [
  { nombre: 'portada', ruta: '/' },
  { nombre: 'buscar', ruta: '/buscar' },
  { nombre: 'ediciones', ruta: '/ediciones' },
  { nombre: 'mazos-populares', ruta: '/mazos-populares' },
  { nombre: 'entrar', ruta: '/login' },
  { nombre: 'partida', ruta: '/partida' },
  { nombre: 'mazos', ruta: '/mazos' },
  { nombre: 'imprimir', ruta: '/imprimir' },
  { nombre: 'jugar', ruta: '/jugar' },
];
export const ANCHOS = [390, 1440];

/** Con sesión: usuario y contraseña de prueba por variable de entorno (E2E_USUARIO, E2E_CLAVE), nunca en el repo. */
export const PAGINAS_CON_SESION = [
  { nombre: 'coleccion', ruta: '/coleccion' },
  { nombre: 'perfil', ruta: '/perfil' },
  { nombre: 'mazo', ruta: '/mazo/6' },
  { nombre: 'mazo-popular', ruta: '/mazos-populares/7031486' },
  { nombre: 'mazos-con-sesion', ruta: '/mazos' },
  { nombre: 'jugar-con-sesion', ruta: '/jugar' },
];
