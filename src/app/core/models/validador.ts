import { leerListaCompleta } from './listas';
import { Formato } from './formatos';
import { Copia } from './copia';

export interface LineaMazo { copia: Copia; carta: any; }

export type Gravedad = 'error' | 'aviso';
export interface Aviso { gravedad: Gravedad; texto: string; cartas?: string[]; }

/** Cartas con un tope propio de copias (Comprehensive Rules 100.2a y su texto). */
const TOPES: Record<string, number> = { 'Seven Dwarves': 7, 'Nazgûl': 9 };

export function esBasica(carta: any): boolean {
  return /\bBasic\b/.test(carta?.type_line ?? '');
}

function cualquierNumero(carta: any): boolean {
  const t = carta?.oracle_text ?? carta?.card_faces?.map((f: any) => f.oracle_text).join('\n') ?? '';
  return /A deck can have any number of cards named/i.test(t);
}

/** Cuántas copias permite el formato de esta carta. */
export function topeDe(carta: any, f: Formato): number {
  if (esBasica(carta) || cualquierNumero(carta)) { return Infinity; }
  if (TOPES[carta.name]) { return TOPES[carta.name]; }
  if (f.legalidad && carta.legalities?.[f.legalidad] === 'restricted') { return 1; }
  return f.copias;
}

const textoDe = (c: any): string => c?.oracle_text ?? c?.card_faces?.map((f: any) => f.oracle_text).join('\n') ?? '';
const tipoDe = (c: any): string => c?.type_line ?? c?.card_faces?.[0]?.type_line ?? '';

/**
 * Si una carta puede ir de comandante. Reglas vigentes (2025): criatura legendaria;
 * vehículo o nave espacial legendaria con fuerza y resistencia; o el texto «can be your commander».
 * En Brawl vale además cualquier planeswalker legendario.
 */
export function puedeSerComandante(carta: any, brawl = false): boolean {
  const tipo = tipoDe(carta);
  const cara = carta?.card_faces?.[0] ?? carta;
  const conFuerza = cara?.power != null && cara?.toughness != null;
  if (/Legendary/.test(tipo) && /Creature/.test(tipo)) { return true; }
  if (/Legendary/.test(tipo) && /Vehicle|Spacecraft/.test(tipo) && conFuerza) { return true; }
  if (/can be your commander/i.test(textoDe(carta))) { return true; }
  return brawl && /Legendary/.test(tipo) && /Planeswalker/.test(tipo);
}

/** Si dos cartas pueden compartir la zona de mando, y por qué no si no pueden. */
export function parejaDeComandantes(a: any, b: any): string | null {
  const ta = textoDe(a), tb = textoDe(b);
  const con = (t: string) => t.match(/Partner with ([^\n(]+)/)?.[1]?.trim();
  const ca = con(ta), cb = con(tb);
  if (ca || cb) {
    return ca === b.name && cb === a.name ? null : `${ca ? a.name : b.name} solo puede ir con ${ca ?? cb}.`;
  }
  const partner = (t: string) => /(^|\n)Partner( \(|$|\n)/m.test(t);
  if (partner(ta) && partner(tb)) { return null; }
  if (/Friends forever/i.test(ta) && /Friends forever/i.test(tb)) { return null; }
  const fondo = (c: any) => /Background/.test(tipoDe(c));
  const eligeFondo = (t: string) => /Choose a Background/i.test(t);
  if ((eligeFondo(ta) && fondo(b)) || (eligeFondo(tb) && fondo(a))) { return null; }
  if (fondo(a) && fondo(b)) { return 'Dos Backgrounds no pueden ir juntos: uno debe ser un comandante con «Choose a Background».'; }
  const doctor = (c: any) => /Time Lord Doctor/.test(tipoDe(c));
  if ((/Doctor's companion/i.test(ta) && doctor(b)) || (/Doctor's companion/i.test(tb) && doctor(a))) { return null; }
  return 'Dos comandantes solo si los dos tienen Partner o Friends forever, o si uno elige Background o es compañero del Doctor.';
}

const NOMBRE_COLOR: Record<string, string> = { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' };

/**
 * Revisa un mazo. Nunca bloquea: devuelve avisos para que la persona decida.
 * «error» rompe una regla del formato; «aviso» es una recomendación o algo incompleto.
 */
export function validar(lineas: LineaMazo[], f: Formato): Aviso[] {
  const avisos: Aviso[] = [];
  const en = (z: string) => lineas.filter(l => l.copia.zona === z);
  const suma = (ls: LineaMazo[]) => ls.reduce((n, l) => n + l.copia.cantidad, 0);
  const principal = en('principal'), banquillo = en('banquillo'), mando = en('comandante');
  // El comandante cuenta dentro de las 100
  const total = suma(principal) + (f.comandante ? suma(mando) : 0);

  // Tamaño
  if (total < f.minimo) {
    avisos.push({ gravedad: total === 0 ? 'aviso' : 'error', texto: `Faltan ${f.minimo - total} ${f.minimo - total === 1 ? 'carta' : 'cartas'} para el mínimo de ${f.minimo}.` });
  } else if (f.maximo != null && total > f.maximo) {
    avisos.push({ gravedad: 'error', texto: `Sobran ${total - f.maximo} ${total - f.maximo === 1 ? 'carta' : 'cartas'}: ${f.nombre} usa exactamente ${f.maximo}.` });
  }
  const nb = suma(banquillo);
  if (nb > f.banquillo) {
    avisos.push({ gravedad: 'error', texto: f.banquillo === 0
      ? `${f.nombre} no usa banquillo y tienes ${nb} ${nb === 1 ? 'carta' : 'cartas'} en él.`
      : `El banquillo tiene ${nb} cartas; el máximo es ${f.banquillo}.` });
  }

  // Copias por nombre: principal y banquillo juntos (regla 100.2a)
  const porNombre = new Map<string, { n: number; carta: any }>();
  for (const l of lineas) {
    const e = porNombre.get(l.carta.name) ?? { n: 0, carta: l.carta };
    e.n += l.copia.cantidad; porNombre.set(l.carta.name, e);
  }
  const demasiadas = [...porNombre.values()].filter(e => e.n > topeDe(e.carta, f));
  if (demasiadas.length) {
    avisos.push({ gravedad: 'error', cartas: demasiadas.map(e => e.carta.name),
      texto: f.copias === 1
        ? `Solo puede haber una copia de cada carta salvo las tierras básicas: ${demasiadas.map(e => `${e.carta.name} (${e.n})`).join(', ')}.`
        : `Más copias de las permitidas: ${demasiadas.map(e => `${e.carta.name} (${e.n} de ${topeDe(e.carta, f)})`).join(', ')}.` });
  }

  // Legalidad
  if (f.legalidad) {
    const ilegales = [...porNombre.values()].filter(e => {
      const v = e.carta.legalities?.[f.legalidad!];
      return v === 'not_legal' || v === 'banned';
    });
    const prohibidas = ilegales.filter(e => e.carta.legalities?.[f.legalidad!] === 'banned');
    const fuera = ilegales.filter(e => e.carta.legalities?.[f.legalidad!] !== 'banned');
    if (prohibidas.length) {
      avisos.push({ gravedad: 'error', cartas: prohibidas.map(e => e.carta.name), texto: `Prohibidas en ${f.nombre}: ${prohibidas.map(e => e.carta.name).join(', ')}.` });
    }
    if (fuera.length) {
      avisos.push({ gravedad: 'error', cartas: fuera.map(e => e.carta.name), texto: `No son legales en ${f.nombre}: ${fuera.map(e => e.carta.name).join(', ')}. Cuenta la carta, no su edición: ninguna impresión de estas entra.` });
    }
  }

  // Impresiones que solo existen en Arena o MTGO: no se pueden tener en papel
  const digitales = lineas.filter(l => l.carta.digital);
  if (digitales.length) {
    avisos.push({ gravedad: 'aviso', cartas: digitales.map(l => l.carta.name),
      texto: `Impresión solo digital, no existe en papel: ${[...new Set(digitales.map(l => `${l.carta.name} (${l.carta.set_name})`))].join(', ')}. Cámbiala desde el botón de ilustraciones.` });
  }

  // Comandante
  if (f.comandante) {
    const comandantes = mando.map(l => l.carta);
    if (!comandantes.length) {
      avisos.push({ gravedad: 'aviso', texto: 'Elige un comandante: pasa una criatura legendaria al apartado «Comandante».' });
    } else {
      const raras = comandantes.filter(c => !puedeSerComandante(c, /brawl/.test(f.clave)));
      if (raras.length) {
        avisos.push({ gravedad: 'error', cartas: raras.map(c => c.name), texto: `${raras.map(c => c.name).join(', ')} no puede ser comandante.` });
      }
      if (comandantes.length > 2) {
        avisos.push({ gravedad: 'error', texto: `Hay ${comandantes.length} cartas como comandante; como mucho caben dos con Partner o similar.` });
      } else if (comandantes.length === 2) {
        const motivo = parejaDeComandantes(comandantes[0], comandantes[1]);
        if (motivo) { avisos.push({ gravedad: 'error', cartas: comandantes.map(c => c.name), texto: motivo }); }
      }
      const identidad = new Set(comandantes.flatMap(c => c.color_identity ?? []));
      const fueraDeColor = [...porNombre.values()].filter(e => !mando.some(m => m.carta.name === e.carta.name)
        && (e.carta.color_identity ?? []).some((c: string) => !identidad.has(c)));
      if (fueraDeColor.length) {
        const colores = [...identidad].map(c => NOMBRE_COLOR[c]).join(', ') || 'incoloro';
        avisos.push({ gravedad: 'error', cartas: fueraDeColor.map(e => e.carta.name),
          texto: `Fuera de la identidad de color del comandante (${colores}): ${fueraDeColor.map(e => e.carta.name).join(', ')}.` });
      }
    }
  } else if (mando.length) {
    avisos.push({ gravedad: 'aviso', texto: `${f.nombre} no lleva comandante; esas cartas no cuentan hasta que las muevas al mazo.` });
  }
  return avisos;
}

/** Grupos por tipo principal, en el orden habitual de una lista. */
export const GRUPOS = ['Criaturas', 'Planeswalkers', 'Instantáneos', 'Conjuros', 'Artefactos', 'Encantamientos', 'Batallas', 'Tierras', 'Otras'];

export function grupoDe(carta: any): string {
  const t = (carta.type_line ?? carta.card_faces?.[0]?.type_line ?? '').split('//')[0];
  if (/Creature/.test(t)) { return 'Criaturas'; }
  if (/Planeswalker/.test(t)) { return 'Planeswalkers'; }
  if (/Land/.test(t)) { return 'Tierras'; }
  if (/Instant/.test(t)) { return 'Instantáneos'; }
  if (/Sorcery/.test(t)) { return 'Conjuros'; }
  if (/Artifact/.test(t)) { return 'Artefactos'; }
  if (/Enchantment/.test(t)) { return 'Encantamientos'; }
  if (/Battle/.test(t)) { return 'Batallas'; }
  return 'Otras';
}

/** Interpreta una lista pegada: «4 Lightning Bolt», «1x Sol Ring (CMM) 400», secciones «Sideboard», «Commander». */
export function leerLista(texto: string): { cantidad: number; nombre: string; set?: string; numero?: string; zona: string; foil: boolean }[] {
  return leerListaCompleta(texto).lineas;
}
