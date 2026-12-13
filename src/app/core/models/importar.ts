import { Acabado, Estado } from './copia';
import { leerLista } from './validador';

/** Una fila leída de un archivo o lista, antes de buscarla en Scryfall. */
export interface Entrada {
  cantidad: number;
  nombre: string;
  scryfallId?: string;
  set?: string;
  numero?: string;
  acabado: Acabado;
  estado: Estado;
  idioma: string;
  zona: string;
}

export type Origen = 'Moxfield' | 'ManaBox' | 'Archidekt' | 'Deckbox' | 'Dragon Shield' | 'CSV' | 'Lista de texto';

/** CSV con comillas y comas dentro de campos (RFC 4180). */
export function leerCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [], campo = '', comillas = false;
  const sep = detectarSeparador(texto);
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') { comillas = false; }
      else { campo += ch; }
    } else if (ch === '"') { comillas = true; }
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') { i++; }
      fila.push(campo); campo = '';
      if (fila.some(c => c.trim())) { filas.push(fila); }
      fila = [];
    } else { campo += ch; }
  }
  fila.push(campo);
  if (fila.some(c => c.trim())) { filas.push(fila); }
  return filas;
}

function detectarSeparador(t: string): string {
  const primera = t.split(/\r?\n/)[0] ?? '';
  return (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : (primera.includes('\t') && !primera.includes(',') ? '\t' : ',');
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/** Nombres de columna de cada aplicación para cada dato. */
const COLUMNAS: Record<string, string[]> = {
  cantidad: ['count', 'quantity', 'qty', 'cantidad', 'amount'],
  nombre: ['name', 'cardname', 'nombre', 'card'],
  scryfallId: ['scryfallid', 'scryfalluuid', 'scryfall'],
  set: ['setcode', 'editioncode', 'set', 'edition', 'expansioncode'],
  numero: ['collectornumber', 'cardnumber', 'number', 'cn', 'collectorsnumber'],
  foil: ['foil', 'finish', 'printing', 'isfoil'],
  estado: ['condition', 'estado', 'cond'],
  idioma: ['language', 'lang', 'idioma'],
  zona: ['board', 'section', 'categories', 'category'],
};

export function detectarOrigen(cabecera: string[]): Origen {
  const h = cabecera.map(norm).join('|');
  if (h.includes('manaboxid')) { return 'ManaBox'; }
  if (h.includes('tradelistcount') && h.includes('alter') && h.includes('proxy')) { return 'Moxfield'; }
  if (h.includes('tradelistcount')) { return 'Deckbox'; }
  if (h.includes('finish') && h.includes('editioncode')) { return 'Archidekt'; }
  if (h.includes('foldername') || (h.includes('setcode') && h.includes('printing'))) { return 'Dragon Shield'; }
  return 'CSV';
}

const ESTADOS: Record<string, Estado> = {
  mint: 'MT', m: 'MT', mt: 'MT', nearmint: 'NM', nm: 'NM', excellent: 'EX', ex: 'EX', good: 'GD', gd: 'GD',
  lightlyplayed: 'LP', lp: 'LP', slightlyplayed: 'LP', sp: 'LP', played: 'PL', pl: 'PL', moderatelyplayed: 'PL', mp: 'PL',
  heavilyplayed: 'PO', hp: 'PO', poor: 'PO', po: 'PO', damaged: 'PO', dmg: 'PO',
};

const IDIOMAS: Record<string, string> = {
  english: 'en', en: 'en', spanish: 'es', es: 'es', espanol: 'es', french: 'fr', fr: 'fr', german: 'de', de: 'de',
  italian: 'it', it: 'it', portuguese: 'pt', pt: 'pt', japanese: 'ja', ja: 'ja', jp: 'ja', korean: 'ko', ko: 'ko', kr: 'ko',
  russian: 'ru', ru: 'ru', chinesesimplified: 'zhs', zhs: 'zhs', simplifiedchinese: 'zhs', chinesetraditional: 'zht', zht: 'zht',
  traditionalchinese: 'zht', phyrexian: 'ph', ph: 'ph',
};

function acabadoDe(v: string): Acabado {
  const n = norm(v);
  if (n.includes('etched')) { return 'etched'; }
  if (n === 'foil' || n === 'true' || n === 'yes' || n === '1' || n === 'si' || (n.includes('foil') && !n.includes('non'))) { return 'foil'; }
  return 'normal';
}

/** Lee un archivo CSV de cualquiera de las aplicaciones conocidas. */
export function leerArchivo(texto: string): { origen: Origen; entradas: Entrada[]; avisos: string[] } {
  const filas = leerCsv(texto.replace(/^﻿/, ''));
  const avisos: string[] = [];
  // Deckbox y otros a veces ponen una línea «sep=,» al principio
  if (filas[0]?.length === 1 && /^sep=/i.test(filas[0][0])) { filas.shift(); }
  const cabecera = filas.shift() ?? [];
  const origen = detectarOrigen(cabecera);
  const indice: Record<string, number> = {};
  const hs = cabecera.map(norm);
  for (const [clave, nombres] of Object.entries(COLUMNAS)) {
    const i = nombres.map(n => hs.indexOf(n)).find(i => i >= 0);
    if (i != null && i >= 0) { indice[clave] = i; }
  }
  // «Edition» en Deckbox y Moxfield es el nombre de la edición o un código corto: solo sirve si parece código
  if (indice['nombre'] == null) { return { origen, entradas: [], avisos: ['No encontramos una columna con el nombre de la carta.'] }; }
  const entradas: Entrada[] = [];
  for (const f of filas) {
    const v = (k: string) => (indice[k] != null ? (f[indice[k]] ?? '').trim() : '');
    const nombre = v('nombre');
    if (!nombre) { continue; }
    let set = v('set').toLowerCase();
    if (set && !/^[a-z0-9]{2,6}$/.test(set)) { set = ''; }
    const zonaBruta = norm(v('zona'));
    entradas.push({
      cantidad: Math.max(1, parseInt(v('cantidad'), 10) || 1),
      nombre,
      scryfallId: /^[0-9a-f-]{36}$/i.test(v('scryfallId')) ? v('scryfallId').toLowerCase() : undefined,
      set: set || undefined,
      numero: v('numero') || undefined,
      acabado: acabadoDe(v('foil')),
      estado: ESTADOS[norm(v('estado'))] ?? 'NM',
      idioma: IDIOMAS[norm(v('idioma'))] ?? 'en',
      zona: /side/.test(zonaBruta) ? 'banquillo' : /commander/.test(zonaBruta) ? 'comandante' : 'principal',
    });
  }
  if (!entradas.length) { avisos.push('El archivo no tiene cartas.'); }
  return { origen, entradas, avisos };
}

/** Lee una lista pegada como texto. */
export function leerTexto(texto: string): Entrada[] {
  return leerLista(texto).map(l => ({
    cantidad: l.cantidad, nombre: l.nombre, set: l.set, numero: l.numero, acabado: l.foil ? 'foil' : 'normal',
    estado: 'NM', idioma: 'en', zona: l.zona,
  }));
}

/** El identificador más preciso que se puede pedir a Scryfall. */
export function identificador(e: Entrada): any {
  if (e.scryfallId) { return { id: e.scryfallId }; }
  if (e.set && e.numero) { return { set: e.set, collector_number: e.numero }; }
  if (e.set) { return { name: e.nombre.split(' // ')[0], set: e.set }; }
  return { name: e.nombre.split(' // ')[0] };
}

/** ¿La impresión es la exacta o una aproximada por nombre? */
export function exacta(e: Entrada): boolean { return !!(e.scryfallId || (e.set && e.numero)); }

// ---------- Exportar ----------

const campo = (v: any) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const NOMBRE_ESTADO: Record<string, string> = { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Lightly Played', PL: 'Played', PO: 'Poor' };
const NOMBRE_IDIOMA: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', ja: 'Japanese', ko: 'Korean', ru: 'Russian', zhs: 'Chinese Simplified', zht: 'Chinese Traditional', ph: 'Phyrexian' };

/** CSV que Moxfield, ManaBox, Archidekt y Deckbox reconocen: nombres de columna comunes y Scryfall ID. */
export function aCsv(lineas: { copia: any; carta: any }[]): string {
  const cab = ['Count', 'Name', 'Edition', 'Collector Number', 'Foil', 'Condition', 'Language', 'Scryfall ID'];
  const filas = lineas.map(({ copia, carta }) => [
    copia.cantidad, carta.name, carta.set, carta.collector_number,
    copia.acabado === 'foil' ? 'foil' : copia.acabado === 'etched' ? 'etched' : '',
    NOMBRE_ESTADO[copia.estado] ?? 'Near Mint', NOMBRE_IDIOMA[copia.idioma] ?? 'English', carta.id,
  ].map(campo).join(','));
  return [cab.join(','), ...filas].join('\n') + '\n';
}

/** Lista de texto con edición y número: «4 Lightning Bolt (M10) 146». */
export function aTexto(lineas: { copia: any; carta: any }[]): string {
  return lineas.map(({ copia, carta }) => `${copia.cantidad} ${carta.name} (${String(carta.set).toUpperCase()}) ${carta.collector_number}${copia.acabado !== 'normal' ? ' *F*' : ''}`).join('\n') + '\n';
}

export function descargar(nombre: string, contenido: string, tipo = 'text/csv'): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
