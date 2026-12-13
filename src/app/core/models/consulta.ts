/**
 * Capa entre la persona y la sintaxis de Scryfall: un formulario se convierte en consulta,
 * una consulta se vuelve a leer como formulario y cada trozo se explica en español.
 * Referencia de la sintaxis: https://scryfall.com/docs/syntax
 */

export type Op = '=' | '>=' | '<=';
export type ModoColor = 'incluye' | 'exacto' | 'como-mucho' | 'identidad';
export type EstadoChip = 'si' | 'no';

export interface Filtro {
  nombre: string;
  texto: string;
  tipos: Record<string, EstadoChip>;
  colores: string[];
  modoColor: ModoColor;
  multicolor: boolean;
  coste: number | null; costeOp: Op;
  fuerza: number | null; fuerzaOp: Op;
  resistencia: number | null; resistenciaOp: Op;
  rarezas: string[];
  edicion: string;
  formato: string;
  habilidades: string[];
  precioMin: number | null;
  precioMax: number | null;
  artista: string;
  detalles: string[];
  orden: string;
  /** Lo que el formulario no sabe representar: se conserva tal cual. */
  otros: string[];
}

export function filtroVacio(): Filtro {
  return {
    nombre: '', texto: '', tipos: {}, colores: [], modoColor: 'incluye', multicolor: false,
    coste: null, costeOp: '=', fuerza: null, fuerzaOp: '>=', resistencia: null, resistenciaOp: '>=',
    rarezas: [], edicion: '', formato: '', habilidades: [], precioMin: null, precioMax: null,
    artista: '', detalles: [], orden: '', otros: [],
  };
}

// ---------- Vocabulario ----------

export const TIPOS_PRINCIPALES: { en: string; es: string }[] = [
  { en: 'creature', es: 'Criatura' }, { en: 'instant', es: 'Instantáneo' }, { en: 'sorcery', es: 'Conjuro' },
  { en: 'artifact', es: 'Artefacto' }, { en: 'enchantment', es: 'Encantamiento' }, { en: 'planeswalker', es: 'Planeswalker' },
  { en: 'land', es: 'Tierra' }, { en: 'battle', es: 'Batalla' },
];
export const SUPERTIPOS: { en: string; es: string }[] = [
  { en: 'legendary', es: 'Legendaria' }, { en: 'basic', es: 'Básica' }, { en: 'snow', es: 'Nevada' }, { en: 'kindred', es: 'Afín' },
];
const NOMBRE_TIPO: Record<string, string> = Object.fromEntries([...TIPOS_PRINCIPALES, ...SUPERTIPOS].map(t => [t.en, t.es]));

/** Subtipos frecuentes con su nombre en español; el resto se muestra en inglés. */
export const SUBTIPOS_ES: Record<string, string> = {
  dragon: 'Dragón', elf: 'Elfo', goblin: 'Trasgo', zombie: 'Zombi', vampire: 'Vampiro', angel: 'Ángel', demon: 'Demonio',
  human: 'Humano', wizard: 'Hechicero', warrior: 'Guerrero', knight: 'Caballero', soldier: 'Soldado', merfolk: 'Tritón',
  spirit: 'Espíritu', beast: 'Bestia', cat: 'Felino', dinosaur: 'Dinosaurio', sliver: 'Fragmentado', faerie: 'Hada',
  giant: 'Gigante', hydra: 'Hidra', sphinx: 'Esfinge', elemental: 'Elemental', wolf: 'Lobo', rogue: 'Pícaro',
  cleric: 'Clérigo', shaman: 'Chamán', pirate: 'Pirata', dwarf: 'Enano', horror: 'Horror', eldrazi: 'Eldrazi',
  equipment: 'Equipo', aura: 'Aura', vehicle: 'Vehículo', saga: 'Saga', forest: 'Bosque', island: 'Isla',
  mountain: 'Montaña', plains: 'Llanura', swamp: 'Pantano', treasure: 'Tesoro', food: 'Comida', god: 'Dios',
  snake: 'Serpiente', bird: 'Ave', insect: 'Insecto', rat: 'Rata', squirrel: 'Ardilla', ninja: 'Ninja', samurai: 'Samurái',
  elephant: 'Elefante', horse: 'Caballo', fish: 'Pez', ox: 'Buey', bear: 'Oso', spider: 'Araña', fungus: 'Hongo', plant: 'Planta', treefolk: 'Bóvido arbóreo', druid: 'Druida', monk: 'Monje', assassin: 'Asesino', berserker: 'Berserker', archer: 'Arquero', advisor: 'Consejero', artificer: 'Artífice', scout: 'Explorador', noble: 'Noble', citizen: 'Ciudadano', mutant: 'Mutante', robot: 'Robot', alien: 'Alienígena', clue: 'Pista', blood: 'Sangre', class: 'Clase', case: 'Caso', room: 'Sala',
  phyrexian: 'Pirexiano', construct: 'Constructo', golem: 'Gólem', wurm: 'Sierpe', kraken: 'Kraken', leviathan: 'Leviatán',
  avatar: 'Avatar', minotaur: 'Minotauro', ogre: 'Ogro', troll: 'Trol', werewolf: 'Hombre lobo', skeleton: 'Esqueleto',
};

export const COLORES: { c: string; es: string }[] = [
  { c: 'W', es: 'blanco' }, { c: 'U', es: 'azul' }, { c: 'B', es: 'negro' }, { c: 'R', es: 'rojo' }, { c: 'G', es: 'verde' }, { c: 'C', es: 'incoloro' },
];

export const RAREZAS: { r: string; es: string }[] = [
  { r: 'c', es: 'Común' }, { r: 'u', es: 'Infrecuente' }, { r: 'r', es: 'Rara' }, { r: 'm', es: 'Mítica' },
];

export const FORMATOS_BUSQUEDA: { f: string; es: string }[] = [
  { f: 'standard', es: 'Standard' }, { f: 'pioneer', es: 'Pioneer' }, { f: 'modern', es: 'Modern' }, { f: 'legacy', es: 'Legacy' },
  { f: 'vintage', es: 'Vintage' }, { f: 'pauper', es: 'Pauper' }, { f: 'commander', es: 'Commander' }, { f: 'brawl', es: 'Brawl' },
  { f: 'historic', es: 'Historic' }, { f: 'timeless', es: 'Timeless' }, { f: 'oathbreaker', es: 'Oathbreaker' }, { f: 'premodern', es: 'Premodern' },
];

/** Habilidades más buscadas, con su nombre oficial en español. */
export const HABILIDADES: { en: string; es: string }[] = [
  { en: 'Flying', es: 'Vuela' }, { en: 'Trample', es: 'Arrolla' }, { en: 'Deathtouch', es: 'Toque mortal' },
  { en: 'Lifelink', es: 'Vínculo vital' }, { en: 'Haste', es: 'Prisa' }, { en: 'First strike', es: 'Daña primero' },
  { en: 'Double strike', es: 'Daña dos veces' }, { en: 'Vigilance', es: 'Vigilancia' }, { en: 'Reach', es: 'Alcance' },
  { en: 'Flash', es: 'Destello' }, { en: 'Hexproof', es: 'Antimaleficio' }, { en: 'Indestructible', es: 'Indestructible' },
  { en: 'Menace', es: 'Amenaza' }, { en: 'Ward', es: 'Custodia' }, { en: 'Defender', es: 'Defensor' },
  { en: 'Protection', es: 'Protección' }, { en: 'Flashback', es: 'Retrospectiva' }, { en: 'Cycling', es: 'Ciclo' },
  { en: 'Convoke', es: 'Convocar' }, { en: 'Cascade', es: 'Cascada' }, { en: 'Kicker', es: 'Estímulo' },
  { en: 'Equip', es: 'Equipar' }, { en: 'Scry', es: 'Adivinar' }, { en: 'Mill', es: 'Moler' },
  { en: 'Proliferate', es: 'Proliferar' }, { en: 'Landfall', es: 'Aterrizaje' }, { en: 'Partner', es: 'Compañero' },
  { en: 'Prowess', es: 'Destreza' }, { en: 'Storm', es: 'Tormenta' }, { en: 'Infect', es: 'Infectar' },
];
const HABILIDAD_ES: Record<string, string> = Object.fromEntries(HABILIDADES.map(h => [h.en.toLowerCase(), h.es]));

export const DETALLES: { q: string; es: string }[] = [
  { q: 'is:commander', es: 'Puede ser comandante' },
  { q: 'is:fullart', es: 'Arte completo' },
  { q: 'is:borderless', es: 'Sin bordes' },
  { q: 'is:extendedart', es: 'Arte extendido' },
  { q: 'is:showcase', es: 'Marco especial' },
  { q: 'not:reprint', es: 'Primera impresión' },
  { q: 'is:reserved', es: 'Lista reservada' },
  { q: 'is:foil', es: 'Existe en foil' },
  { q: 'game:paper', es: 'Impresa en papel' },
  { q: 'is:spell', es: 'Hechizos, sin tierras' },
];

export const ORDENES: { q: string; es: string }[] = [
  { q: '', es: 'Relevancia' }, { q: 'order:name', es: 'Nombre' }, { q: 'order:released', es: 'Más recientes' },
  { q: 'order:eur direction:desc', es: 'Más caras' }, { q: 'order:eur direction:asc', es: 'Más baratas' },
  { q: 'order:cmc', es: 'Coste de maná' }, { q: 'order:edhrec', es: 'Más jugadas en Commander' },
  { q: 'order:power direction:desc', es: 'Más fuerza' }, { q: 'order:set', es: 'Orden de la edición' },
];

// ---------- Trocear ----------

/** Separa la consulta en trozos respetando comillas, paréntesis y expresiones regulares. */
export function trocear(q: string): string[] {
  const trozos: string[] = [];
  let actual = '', nivel = 0, comillas = false, barra = false;
  for (const ch of q.trim()) {
    if (ch === '"' && !barra) { comillas = !comillas; }
    else if (ch === '/' && !comillas && !barra && /[:=]$/.test(actual)) { barra = true; }
    else if (ch === '/' && barra) { barra = false; }
    else if (!comillas && !barra && ch === '(') { nivel++; }
    else if (!comillas && !barra && ch === ')') { nivel = Math.max(0, nivel - 1); }
    if (ch === ' ' && !comillas && !barra && nivel === 0) {
      if (actual) { trozos.push(actual); }
      actual = '';
    } else { actual += ch; }
  }
  if (actual) { trozos.push(actual); }
  // «order:eur direction:desc» se tratan como uno
  const unidos: string[] = [];
  for (const t of trozos) {
    if (/^direction:/i.test(t) && /^order:/i.test(unidos[unidos.length - 1] ?? '')) { unidos[unidos.length - 1] += ' ' + t; }
    else { unidos.push(t); }
  }
  return unidos;
}

const sinComillas = (v: string) => v.replace(/^"(.*)"$/, '$1');
const conComillas = (v: string) => (/[\s:()]/.test(v) ? `"${v.replace(/"/g, '')}"` : v);
const opDe = (s: string): Op => (s === '>=' || s === '>' ? '>=' : s === '<=' || s === '<' ? '<=' : '=');
export const esPalabraSuelta = (t: string) => !/[:<>=!()]/.test(t) && !t.startsWith('-') && !/^or$/i.test(t);

// ---------- Formulario → consulta ----------

export function aConsulta(f: Filtro): string {
  const p: string[] = [];
  const n = f.nombre.trim();
  // Palabras sueltas: Scryfall busca cada una en el nombre, en cualquier orden
  if (n) { p.push(...n.split(/\s+/).map(w => esPalabraSuelta(w) ? w : `name:${conComillas(w)}`)); }
  for (const frase of f.texto.split(/;/).map(s => s.trim()).filter(Boolean)) { p.push(`o:${conComillas(frase)}`); }
  for (const [t, e] of Object.entries(f.tipos)) { p.push(`${e === 'no' ? '-' : ''}t:${conComillas(t)}`); }
  if (f.colores.length) {
    const cs = f.colores.join('').toLowerCase();
    if (f.modoColor === 'identidad') { p.push(`id<=${cs}`); }
    else if (cs === 'c') { p.push('c=c'); }
    else { p.push(`c${f.modoColor === 'exacto' ? '=' : f.modoColor === 'como-mucho' ? '<=' : '>='}${cs}`); }
  }
  if (f.multicolor) { p.push('c:m'); }
  if (f.coste != null) { p.push(`mv${f.costeOp}${f.coste}`); }
  if (f.fuerza != null) { p.push(`pow${f.fuerzaOp}${f.fuerza}`); }
  if (f.resistencia != null) { p.push(`tou${f.resistenciaOp}${f.resistencia}`); }
  if (f.rarezas.length === 1) { p.push(`r:${f.rarezas[0]}`); }
  else if (f.rarezas.length > 1) { p.push(`(${f.rarezas.map(r => `r:${r}`).join(' or ')})`); }
  if (f.edicion) { p.push(`e:${f.edicion}`); }
  if (f.formato) { p.push(`f:${f.formato}`); }
  for (const h of f.habilidades) { p.push(`kw:${conComillas(h.toLowerCase())}`); }
  if (f.precioMin != null) { p.push(`eur>=${f.precioMin}`); }
  if (f.precioMax != null) { p.push(`eur<=${f.precioMax}`); }
  if (f.artista.trim()) { p.push(`a:${conComillas(f.artista.trim())}`); }
  p.push(...f.detalles, ...f.otros);
  if (f.orden) { p.push(f.orden); }
  return p.join(' ');
}

// ---------- Consulta → formulario ----------

export function aFiltro(q: string): Filtro {
  const f = filtroVacio();
  const nombreSuelto: string[] = [];
  const texto: string[] = [];
  for (const t of trocear(q)) {
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(-)?(?:t|type):(.+)$/i))) { f.tipos[sinComillas(m[2]).toLowerCase()] = m[1] ? 'no' : 'si'; }
    else if ((m = t.match(/^(?:o|oracle):(.+)$/i)) && !m[1].startsWith('/')) { texto.push(sinComillas(m[1])); }
    else if ((m = t.match(/^name:(.+)$/i))) { f.nombre = sinComillas(m[1]); }
    else if (/^(?:c|color):m$/i.test(t)) { f.multicolor = true; }
    else if ((m = t.match(/^(?:c|color|colors)(>=|<=|=|:)([wubrgc]+)$/i))) {
      f.colores = m[2].toLowerCase() === 'c' ? ['C'] : m[2].toUpperCase().split('');
      f.modoColor = m[1] === '=' ? 'exacto' : m[1] === '<=' ? 'como-mucho' : 'incluye';
    }
    else if ((m = t.match(/^(?:id|identity)(<=|:)([wubrgc]+)$/i))) { f.colores = m[2].toUpperCase().split(''); f.modoColor = 'identidad'; }
    else if ((m = t.match(/^(?:mv|cmc|manavalue)(>=|<=|=|:|>|<)(\d+)$/i))) { f.coste = +m[2]; f.costeOp = opDe(m[1]); }
    else if ((m = t.match(/^(?:pow|power)(>=|<=|=|:|>|<)(\d+)$/i))) { f.fuerza = +m[2]; f.fuerzaOp = opDe(m[1]); }
    else if ((m = t.match(/^(?:tou|toughness)(>=|<=|=|:|>|<)(\d+)$/i))) { f.resistencia = +m[2]; f.resistenciaOp = opDe(m[1]); }
    else if ((m = t.match(/^(?:r|rarity)[:=]([cumr])\w*$/i))) { f.rarezas = [m[1].toLowerCase()]; }
    else if ((m = t.match(/^\(((?:r:[cumr]\s*(?:or\s*)?)+)\)$/i))) { f.rarezas = [...m[1].matchAll(/r:([cumr])/gi)].map(x => x[1].toLowerCase()); }
    else if ((m = t.match(/^(?:e|s|set|edition):(\w+)$/i))) { f.edicion = m[1].toLowerCase(); }
    else if ((m = t.match(/^(?:f|format|legal):(\w+)$/i))) { f.formato = m[1].toLowerCase(); }
    else if ((m = t.match(/^(?:kw|keyword):(.+)$/i))) {
      const k = sinComillas(m[1]).toLowerCase();
      f.habilidades.push(HABILIDADES.find(h => h.en.toLowerCase() === k)?.en ?? k);
    }
    else if ((m = t.match(/^eur>=?(\d+(?:\.\d+)?)$/i))) { f.precioMin = +m[1]; }
    else if ((m = t.match(/^eur<=?(\d+(?:\.\d+)?)$/i))) { f.precioMax = +m[1]; }
    else if ((m = t.match(/^(?:a|artist):(.+)$/i))) { f.artista = sinComillas(m[1]); }
    else if (DETALLES.some(d => d.q === t.toLowerCase())) { f.detalles.push(t.toLowerCase()); }
    else if (/^order:/i.test(t) && ORDENES.some(o => o.q === t.toLowerCase())) { f.orden = t.toLowerCase(); }
    else if (esPalabraSuelta(t)) { nombreSuelto.push(sinComillas(t)); }
    else { f.otros.push(t); }
  }
  if (nombreSuelto.length) { f.nombre = [f.nombre, ...nombreSuelto].filter(Boolean).join(' '); }
  f.texto = texto.join('; ');
  return f;
}

/** Cuántos filtros tiene la consulta además del nombre (para el botón). */
export function cuantosFiltros(q: string): number {
  return trocear(q).filter(t => !esPalabraSuelta(t) && !/^name:/i.test(t) && !/^order:/i.test(t)).length;
}

// ---------- Explicar cada trozo ----------

export interface Pieza { trozo: string; que: string; valor: string; negada: boolean; }

const listaColores = (cs: string) => cs.toUpperCase().split('').map(c => COLORES.find(x => x.c === c)?.es ?? c);
const unir = (xs: string[], y = 'y') => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ` ${y} ` + xs[xs.length - 1];
const OPS: Record<string, string> = { '>=': 'como mínimo', '>': 'más de', '<=': 'como mucho', '<': 'menos de', '=': '', ':': '', '!=': 'distinto de' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Nombre en español de un tipo o subtipo, si lo tenemos. */
export function tipoEnEspanol(en: string): string { const k = en.toLowerCase(); return NOMBRE_TIPO[k] ?? SUBTIPOS_ES[k] ?? cap(en); }

/** Explica la consulta en piezas legibles; nombreEdicion traduce códigos de edición. */
export function explicar(q: string, nombreEdicion: (code: string) => string = c => c.toUpperCase()): Pieza[] {
  const piezas: Pieza[] = [];
  const nombre: string[] = [];
  for (const bruto of trocear(q)) {
    const negada = bruto.startsWith('-') && bruto.length > 1;
    const t = negada ? bruto.slice(1) : bruto;
    let m: RegExpMatchArray | null;
    const pieza = (que: string, valor: string) => piezas.push({ trozo: bruto, que, valor, negada });
    if ((m = t.match(/^(?:t|type):(.+)$/i))) { pieza('Tipo', tipoEnEspanol(sinComillas(m[1]))); }
    else if ((m = t.match(/^(?:o|oracle):(.+)$/i))) { pieza('Texto', `«${sinComillas(m[1])}»`); }
    else if ((m = t.match(/^(?:fo|fulloracle):(.+)$/i))) { pieza('Texto completo', `«${sinComillas(m[1])}»`); }
    else if ((m = t.match(/^name:(.+)$/i))) { pieza('Nombre', sinComillas(m[1])); }
    else if ((m = t.match(/^(?:c|color|colors)(>=|<=|=|:|>|<)(.+)$/i))) {
      const v = m[2].toLowerCase();
      if (v === 'm' || v === 'multicolor') { pieza('Color', 'multicolor'); }
      else if (v === 'c' || v === 'colorless') { pieza('Color', 'incoloro'); }
      else {
        const modo = m[1] === '=' ? 'exactamente ' : m[1] === '<=' ? 'como mucho ' : m[1] === '<' ? 'menos que ' : 'incluye ';
        pieza('Color', modo + unir(listaColores(v)));
      }
    }
    else if ((m = t.match(/^(?:id|identity|ci)(>=|<=|=|:)(.+)$/i))) { pieza('Identidad', (m[1] === '>=' ? 'incluye ' : 'cabe en ') + unir(listaColores(m[2]))); }
    else if ((m = t.match(/^(?:mv|cmc|manavalue)(>=|<=|!=|=|:|>|<)(\w+)$/i))) {
      pieza('Coste de maná', m[2] === 'even' ? 'par' : m[2] === 'odd' ? 'impar' : `${OPS[m[1]]} ${m[2]}`.trim());
    }
    else if ((m = t.match(/^(?:pow|power)(>=|<=|!=|=|:|>|<)(\S+)$/i))) { pieza('Fuerza', `${OPS[m[1]]} ${m[2]}`.trim()); }
    else if ((m = t.match(/^(?:tou|toughness)(>=|<=|!=|=|:|>|<)(\S+)$/i))) { pieza('Resistencia', `${OPS[m[1]]} ${m[2]}`.trim()); }
    else if ((m = t.match(/^(?:loy|loyalty)(>=|<=|!=|=|:|>|<)(\S+)$/i))) { pieza('Lealtad', `${OPS[m[1]]} ${m[2]}`.trim()); }
    else if ((m = t.match(/^(?:r|rarity)(>=|<=|=|:|>|<)(\w+)$/i))) {
      const r = RAREZAS.find(x => x.r === m![2][0].toLowerCase())?.es ?? m[2];
      pieza('Rareza', `${OPS[m[1]]} ${r.toLowerCase()}`.trim());
    }
    else if ((m = t.match(/^\(((?:r:[cumr]\s*(?:or\s*)?)+)\)$/i))) {
      pieza('Rareza', unir([...m[1].matchAll(/r:([cumr])/gi)].map(x => RAREZAS.find(r => r.r === x[1].toLowerCase())!.es.toLowerCase()), 'o'));
    }
    else if ((m = t.match(/^(?:e|s|set|edition):(\w+)$/i))) { pieza('Edición', nombreEdicion(m[1].toLowerCase())); }
    else if ((m = t.match(/^(?:f|format|legal):(\w+)$/i))) { pieza('Legal en', FORMATOS_BUSQUEDA.find(x => x.f === m![1].toLowerCase())?.es ?? cap(m[1])); }
    else if ((m = t.match(/^banned:(\w+)$/i))) { pieza('Prohibida en', cap(m[1])); }
    else if ((m = t.match(/^(?:kw|keyword):(.+)$/i))) { const k = sinComillas(m[1]).toLowerCase(); pieza('Habilidad', HABILIDAD_ES[k] ?? cap(k)); }
    else if ((m = t.match(/^(eur|usd|tix)(>=|<=|=|:|>|<)(\d+(?:\.\d+)?)$/i))) {
      const mon = m[1].toLowerCase() === 'eur' ? '€' : m[1].toLowerCase() === 'usd' ? '$' : 'tix';
      pieza('Precio', `${OPS[m[2]] || 'exactamente'} ${m[3].replace('.', ',')} ${mon}`);
    }
    else if ((m = t.match(/^(?:a|artist):(.+)$/i))) { pieza('Ilustración de', sinComillas(m[1])); }
    else if ((m = t.match(/^(?:ft|flavor):(.+)$/i))) { pieza('Ambientación', `«${sinComillas(m[1])}»`); }
    else if ((m = t.match(/^(?:lang|language):(\w+)$/i))) { pieza('Idioma', m[1]); }
    else if ((m = t.match(/^year(>=|<=|=|:|>|<)(\d{4})$/i))) { pieza('Año', `${OPS[m[1]]} ${m[2]}`.trim()); }
    else if (/^order:/i.test(t)) { pieza('Orden', ORDENES.find(o => o.q === t.toLowerCase())?.es ?? t.slice(6)); }
    else if ((m = t.match(/^(is|not|game|has):(\w+)$/i))) {
      pieza('Detalle', DETALLES.find(x => x.q === t.toLowerCase())?.es ?? `${m[1].toLowerCase() === 'not' ? 'no ' : ''}${m[2]}`);
    }
    else if (esPalabraSuelta(t) && !negada) { nombre.push(sinComillas(t)); }
    else { pieza('Filtro', bruto); }
  }
  if (nombre.length) { piezas.unshift({ trozo: '', que: 'Nombre', valor: nombre.join(' '), negada: false }); }
  return piezas;
}

/** Quita una pieza de la consulta y devuelve el resto. */
export function quitar(q: string, pieza: Pieza): string {
  const ts = trocear(q);
  if (!pieza.trozo) { return ts.filter(t => !esPalabraSuelta(t)).join(' '); }
  const i = ts.indexOf(pieza.trozo);
  if (i >= 0) { ts.splice(i, 1); }
  return ts.join(' ');
}

/** Separa lo que se escribe como nombre de los filtros: el nombre va al campo grande, los filtros a la leyenda. */
export function partirConsulta(q: string): { nombre: string; filtros: string } {
  const ts = trocear(q);
  return { nombre: ts.filter(esPalabraSuelta).map(t => t.replace(/^"(.*)"$/, '$1')).join(' '), filtros: ts.filter(t => !esPalabraSuelta(t)).join(' ') };
}
