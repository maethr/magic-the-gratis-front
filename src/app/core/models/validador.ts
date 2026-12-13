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

export function puedeSerComandante(carta: any): boolean {
  const tipo = carta?.type_line ?? carta?.card_faces?.[0]?.type_line ?? '';
  const texto = carta?.oracle_text ?? carta?.card_faces?.map((f: any) => f.oracle_text).join('\n') ?? '';
  return (/Legendary/.test(tipo) && /Creature/.test(tipo)) || /can be your commander/i.test(texto)
    || (/Legendary/.test(tipo) && /Planeswalker/.test(tipo) && /brawl/i.test(texto));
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
      avisos.push({ gravedad: 'error', cartas: fuera.map(e => e.carta.name), texto: `No son legales en ${f.nombre}: ${fuera.map(e => e.carta.name).join(', ')}.` });
    }
  }

  // Comandante
  if (f.comandante) {
    const comandantes = mando.map(l => l.carta);
    if (!comandantes.length) {
      avisos.push({ gravedad: 'aviso', texto: 'Elige un comandante: pasa una criatura legendaria a la zona de mando.' });
    } else {
      const raras = comandantes.filter(c => !puedeSerComandante(c));
      if (raras.length) {
        avisos.push({ gravedad: 'error', cartas: raras.map(c => c.name), texto: `${raras.map(c => c.name).join(', ')} no puede ser comandante.` });
      }
      if (comandantes.length > 2) {
        avisos.push({ gravedad: 'error', texto: `Hay ${comandantes.length} cartas en la zona de mando; como mucho caben dos con Partner o similar.` });
      } else if (comandantes.length === 2) {
        const pareja = comandantes.every(c => /Partner|Friends forever|Choose a Background|Doctor's companion/i.test(c.oracle_text ?? c.card_faces?.map((x: any) => x.oracle_text).join(' ') ?? '')
          || /Background/.test(c.type_line ?? ''));
        if (!pareja) { avisos.push({ gravedad: 'error', texto: 'Dos comandantes solo si ambos tienen Partner, Friends forever o similar.' }); }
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
    avisos.push({ gravedad: 'aviso', texto: `${f.nombre} no tiene zona de mando; esas cartas no cuentan.` });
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
  const salida: { cantidad: number; nombre: string; set?: string; numero?: string; zona: string; foil: boolean }[] = [];
  let zona = 'principal';
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.trim();
    if (!linea || linea.startsWith('//') || linea.startsWith('#')) {
      if (/side|banquillo/i.test(linea)) { zona = 'banquillo'; }
      continue;
    }
    const cabecera = linea.replace(/[:\s]+$/, '').toLowerCase();
    if (/^(sideboard|banquillo|side)$/.test(cabecera)) { zona = 'banquillo'; continue; }
    if (/^(commander|comandante|command zone)$/.test(cabecera)) { zona = 'comandante'; continue; }
    if (/^(deck|mainboard|main|principal|mazo|companion|compañero|maybeboard)$/.test(cabecera)) {
      zona = cabecera === 'companion' || cabecera === 'compañero' ? 'companero' : 'principal'; continue;
    }
    if (/^SB:\s*/i.test(linea)) {
      const r = leerLista(linea.replace(/^SB:\s*/i, ''))[0];
      if (r) { salida.push({ ...r, zona: 'banquillo' }); }
      continue;
    }
    const m = linea.match(/^(\d+)\s*x?\s+(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([\w★-]+))?)?(\s+\*F\*)?\s*$/i);
    if (m) {
      salida.push({ cantidad: +m[1], nombre: m[2].trim(), set: m[3]?.toLowerCase(), numero: m[4], zona, foil: !!m[5] });
    } else {
      salida.push({ cantidad: 1, nombre: linea, zona, foil: false });
    }
  }
  return salida;
}
