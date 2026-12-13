# Dirección visual: «Teñido de maná»

La interfaz no tiene un color propio: toma el de lo que miras. Las cinco manas (blanco, azul,
negro, rojo y verde) son el sistema de color. Una carta mono-roja tiñe el éter del fondo de rojo,
una multicolor lo mezcla y una incolora lo deja en plata. Las cartas son la única imagen de la app
y se tratan como objetos físicos: se inclinan bajo el puntero y su lámina refleja la luz.

## Color

| Nombre | Hex | Uso |
|---|---|---|
| Éter | `#17132B` | Fondo base, un violeta tinta (no negro) |
| Bruma | `#231E3D` | Superficies elevadas, campos de texto |
| Pergamino | `#EEE7D7` | Texto principal |
| Ceniza | `#9C94B3` | Texto secundario |
| Manas W U B R G | `#F2E6C2` `#4A9BE0` `#9A86A8` `#E5543B` `#3FAE77` | Tinte de contexto, nunca decoración |
| Plata (incoloro) | `#B9C2CC` | Tinte por defecto |

La acción principal usa el tinte del contexto (`--tinte`), así que cambia de pantalla en pantalla.

## Tipografía

- **Gloock**: titulares y nombres de carta. Un solo peso, alto contraste, de grabado.
- **Spectral**: todo lo demás, desde la interfaz hasta el texto de reglas. La cursiva es para el
  texto de ambientación.
- Escala 1.25: 14 · 16 · 20 · 25 · 31 · 39 · 61 · 95 px. Interlineado 1.55 en el texto corrido.

## Composición

- Un raíl vertical a la izquierda en escritorio (emblema, Colección, Buscar, Perfil y Salir) y una
  barra inferior en móvil. El contenido va alineado a la izquierda con medida máxima de 72 ch en el
  texto.
- Las rejillas de cartas usan `auto-fill` con un mínimo de 220 px. El selector de densidad elige
  entre cómoda y compacta.
- La ficha de carta es asimétrica: la carta grande a la izquierda, fija al hacer scroll, y el texto
  a la derecha.

## Movimiento

- **Lo memorable:** la carta morfa de la rejilla a la ficha con View Transitions y se inclina con
  lámina holográfica bajo el puntero.
- Un solo momento orquestado por pantalla: la rejilla aparece en abanico escalonado.
- El éter del fondo cambia de tinte con una transición lenta.
- Con `prefers-reduced-motion` desaparece todo el movimiento.

## Bitácora de iteraciones

- v1: sistema base, raíl, éter y todas las pantallas reescritas sin Bootstrap. La compilación baja de
  1,17 MB a 945 kB.
- v2: la carta viaja de la rejilla a su ficha con sus datos, así la transición encuentra su destino.
  Guardar en un álbum se hace con un menú propio en lugar de SweetAlert. Los avisos son breves.
- v3: aura con la ilustración desenfocada en la ficha y un éter más intenso. `body` es transparente,
  porque su fondo tapaba las capas con z-index negativo. Arreglado el desbordamiento del buscador en
  móvil, que ahora tiene rejilla a dos columnas.
- Pendiente de probar en un navegador real: el vuelo de la carta con View Transitions y la lámina al
  pasar el puntero. El navegador de pruebas casi no pinta fotogramas.
