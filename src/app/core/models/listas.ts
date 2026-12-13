/**
 * Lee listas de mazos tal como se comparten en internet. Formatos aceptados:
 * - Arena y Moxfield: «4 Lightning Bolt (M10) 146», «*F*», secciones About/Commander/Deck/Sideboard/Companion.
 * - MTGO (.txt/.dek en texto): «4 Lightning Bolt», banquillo tras una línea en blanco.
 * - Archidekt: «1x Sol Ring (cmm) 410 [Ramp]», categorías «[Commander{top}]» y «[Sideboard]», etiquetas ^…^.
 * - TappedOut: «1x Atraxa, Praetors' Voice *CMDR*», «*F*», «*E*».
 * - MTGGoldfish y Deckstats: «//Main», «//Sideboard», «SB: 2 Duress», comentarios con //.
 * - Forge (.dck): «[Main]», «[Sideboard]», «[Commander]», «4 Lightning Bolt|M10|1».
 * - XMage (.dck): «4 [M10:146] Lightning Bolt», «SB: 1 [M10:146] Duress».
 * - Cockatrice (.cod): XML con <zone name="main|side"> y <card number="4" name="…"/>.
 */

export interface LineaLeida { cantidad: number; nombre: string; set?: string; numero?: string; zona: string; foil: boolean; }
export interface ListaLeida { lineas: LineaLeida[]; nombre?: string; formato: string; }

const ZONA_CABECERA: [RegExp, string | null][] = [
  [/^(sideboard|side ?board|banquillo|side|sb)$/, 'banquillo'],
  [/^(commanders?|comandantes?|command zone|commander zone)$/, 'comandante'],
  [/^(companions?|compañeros?)$/, 'companero'],
  [/^(deck|main ?deck|main ?board|main|principal|mazo|cards|cartas)$/, 'principal'],
  [/^(maybe ?board|maybe|considering|tokens?( & extras)?|extras|fichas|attractions?|stickers?|about|acerca de)$/, null],
];

function zonaDeCabecera(linea: string): string | null | undefined {
  const t = linea.replace(/^\/\/\s*|^#+\s*|^\[|\]$/g, '').replace(/\s*\(\d+\)\s*$/, '').replace(/[:\s]+$/, '').trim().toLowerCase();
  for (const [re, zona] of ZONA_CABECERA) { if (re.test(t)) { return zona; } }
  return undefined;
}

/** Lee una línea de carta en cualquiera de los formatos; null si no lo parece. */
export function leerLineaCarta(bruta: string): Omit<LineaLeida, 'zona'> & { marcaComandante: boolean; categoria?: string } | null {
  let s = bruta.trim().replace(/\t+/g, ' ');
  if (!s) { return null; }
  let foil = false, marcaComandante = false, categoria: string | undefined;
  // Marcas de TappedOut y Moxfield
  if (/\*CMDR\*/i.test(s)) { marcaComandante = true; s = s.replace(/\*CMDR\*/ig, ''); }
  if (/\*[FE]\*|\(F\)|\[foil\]/i.test(s)) { foil = true; s = s.replace(/\*[FE]\*|\(F\)|\[foil\]/ig, ''); }
  // Etiquetas y categorías de Archidekt
  s = s.replace(/\^[^^]*\^/g, '');
  const cat = s.match(/\s\[([^\]]*[A-Za-z][^\]:]*)\]\s*$/);
  if (cat && !/^[A-Z0-9]{2,6}$/.test(cat[1])) { categoria = cat[1].replace(/\{[^}]*\}/g, '').split(',')[0].trim(); s = s.slice(0, cat.index); }
  s = s.trim();

  // Cantidad: «4 », «4x », «x4 » o «Nombre x4»
  let cantidad = 1;
  let m = s.match(/^(\d{1,3})\s*[xX×]\s*(.+)$/) || s.match(/^(\d{1,3})\s+(.+)$/) || s.match(/^[xX×](\d{1,3})\s+(.+)$/);
  if (m) { cantidad = +m[1]; s = m[2]; }
  else if ((m = s.match(/^(.+?)\s+[xX×](\d{1,3})$/))) { cantidad = +m[2]; s = m[1]; }

  let set: string | undefined, numero: string | undefined;
  // XMage: [SET:123] Nombre
  if ((m = s.match(/^\[([A-Za-z0-9]{2,6}):([\w★-]+)\]\s+(.+)$/))) { set = m[1]; numero = m[2]; s = m[3]; }
  // Forge: Nombre|SET|arte
  else if ((m = s.match(/^([^|]+)\|([A-Za-z0-9]{2,6})(?:\|\d+)?$/))) { s = m[1]; set = m[2]; }
  // Arena/Moxfield/Archidekt: Nombre (SET) 123  o  Nombre [SET] 123
  else if ((m = s.match(/^(.+?)\s+[([]([A-Za-z0-9]{2,6})[)\]](?:\s+([\w★-]+))?$/))) { s = m[1]; set = m[2]; numero = m[3]; }

  const nombre = s.replace(/\s+/g, ' ').trim();
  if (!nombre || /^\d+$/.test(nombre)) { return null; }
  return { cantidad: Math.max(1, Math.min(cantidad, 999)), nombre, set: set?.toLowerCase(), numero, foil, marcaComandante, categoria };
}

function leerCockatrice(xml: string): ListaLeida | null {
  if (!/<cockatrice_deck|<zone\s/i.test(xml)) { return null; }
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const lineas: LineaLeida[] = [];
  doc.querySelectorAll('zone').forEach(z => {
    const zona = /side/i.test(z.getAttribute('name') ?? '') ? 'banquillo' : 'principal';
    z.querySelectorAll('card').forEach(c => lineas.push({
      cantidad: +(c.getAttribute('number') ?? 1) || 1, nombre: c.getAttribute('name') ?? '', zona, foil: false,
      set: c.getAttribute('setShortName')?.toLowerCase() || undefined, numero: c.getAttribute('collectorNumber') || undefined,
    }));
  });
  return { lineas: lineas.filter(l => l.nombre), nombre: doc.querySelector('deckname')?.textContent?.trim() || undefined, formato: 'Cockatrice' };
}

export function leerListaCompleta(texto: string): ListaLeida {
  const xml = leerCockatrice(texto);
  if (xml) { return xml; }

  const filas = texto.replace(/\r/g, '').split('\n');
  const lineas: LineaLeida[] = [];
  let zona = 'principal', nombre: string | undefined, formato = 'Lista', cabeceras = false, saltar = false, enAbout = false;
  const bloques: number[] = []; // índice de la primera línea de cada bloque separado por líneas en blanco
  let anteriorVacia = true;

  for (const bruta of filas) {
    const linea = bruta.trim();
    if (!linea) { anteriorVacia = true; enAbout = false; continue; }
    // Nombre del mazo en Arena («About / Name X») o en Forge («Name=X»)
    if (enAbout || /^name\s*[=:]/i.test(linea)) {
      const n = linea.match(/^name\s*[=: ]\s*(.+)$/i);
      if (n) { nombre = n[1].trim(); continue; }
    }
    if (/^\[metadata\]$/i.test(linea)) { saltar = true; formato = 'Forge'; continue; }

    const cab = zonaDeCabecera(linea);
    const pareceCabecera = cab !== undefined && !/^\d/.test(linea);
    if (pareceCabecera) {
      cabeceras = true; saltar = cab === null; enAbout = /about/i.test(linea);
      if (cab) { zona = cab; }
      if (linea.startsWith('[')) { formato = 'Forge'; }
      if (linea.startsWith('//')) { formato = 'MTGGoldfish o Deckstats'; }
      anteriorVacia = false;
      continue;
    }
    if (linea.startsWith('//') || linea.startsWith('#') || /^[a-z]+=/i.test(linea)) { continue; }
    if (/^\[.+\]$/.test(linea)) { saltar = !/main|side|commander/i.test(linea); continue; }
    if (saltar) { continue; }

    let destino = zona, texto2 = linea;
    if (/^SB:\s*/i.test(linea)) { destino = 'banquillo'; texto2 = linea.replace(/^SB:\s*/i, ''); formato = /\[\w+:/.test(texto2) ? 'XMage' : formato; }
    const c = leerLineaCarta(texto2);
    if (!c) { continue; }
    if (anteriorVacia) { bloques.push(lineas.length); }
    anteriorVacia = false;
    if (c.marcaComandante) { destino = 'comandante'; formato = 'TappedOut'; }
    if (c.categoria) {
      formato = 'Archidekt';
      const z = zonaDeCabecera(c.categoria);
      if (z === null) { continue; }
      if (z) { destino = z; }
    }
    if (/\(\w{2,6}\)\s+\S+$/.test(texto2) && formato === 'Lista') { formato = 'Arena o Moxfield'; }
    lineas.push({ cantidad: c.cantidad, nombre: c.nombre, set: c.set, numero: c.numero, zona: destino, foil: c.foil });
  }

  // MTGO: sin cabeceras, el último bloque tras una línea en blanco es el banquillo
  if (!cabeceras && bloques.length === 2 && !lineas.some(l => l.zona !== 'principal')) {
    const side = lineas.slice(bloques[1]);
    const n = side.reduce((s, l) => s + l.cantidad, 0);
    const principal = lineas.slice(0, bloques[1]).reduce((s, l) => s + l.cantidad, 0);
    if (n <= 15 && principal >= 40) { side.forEach(l => l.zona = 'banquillo'); formato = 'MTGO'; }
  }
  return { lineas, nombre, formato };
}
