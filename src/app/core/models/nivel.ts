/**
 * Nivel (bracket) de Commander estimado según las reglas de Wizards de 2025:
 * 1-2 sin Game Changers ni destrucción masiva de tierras ni turnos extra encadenados;
 * 3 hasta tres Game Changers; 4 más de tres, o destrucción masiva de tierras.
 * El 5 (cEDH) depende de la intención del mazo y no se puede deducir de la lista.
 * Los combos de dos cartas tampoco se detectan: es una estimación y así se dice.
 */
export interface Nivel {
  nivel: '1-2' | '3' | '4';
  titulo: string;
  gameChangers: string[];
  turnosExtra: string[];
  tierras: string[];
}

/** Destrucción masiva de tierras (lista de Wizards y sus equivalentes más habituales). */
const MASIVAS = new Set(['Armageddon', 'Ravages of War', 'Jokulhaups', 'Obliterate', 'Ruination', 'Winter Orb', 'Static Orb',
  'Sunder', 'Catastrophe', 'Decree of Annihilation', 'Wildfire', 'Destructive Force', 'Impending Disaster', 'Boom // Bust',
  'Back to Basics', 'Blood Moon', 'Epicenter', 'Global Ruin', 'Keldon Firebombers', 'Numot, the Devastator', 'Thoughts of Ruin',
  'Tsunami', 'Devastation', 'Upheaval', 'Hokori, Dust Drinker', 'Rising Waters', 'Contamination', 'Sunder', 'Cataclysm']);

const TITULOS: Record<Nivel['nivel'], string> = { '1-2': 'Casual (1-2)', '3': 'Mejorado (3)', '4': 'Optimizado (4)' };

export function estimarNivel(cartas: { name: string; oracle_text?: string; card_faces?: any[] }[], gameChangers: Set<string>): Nivel {
  const unicas = [...new Map(cartas.filter(c => c?.name).map(c => [c.name, c])).values()];
  const texto = (c: any) => [c.oracle_text, ...(c.card_faces ?? []).map((f: any) => f.oracle_text)].filter(Boolean).join('\n');
  const gc = unicas.filter(c => gameChangers.has(c.name)).map(c => c.name);
  const turnos = unicas.filter(c => /take (an|two) extra turns?/i.test(texto(c))).map(c => c.name);
  const tierras = unicas.filter(c => MASIVAS.has(c.name) || /destroy all lands/i.test(texto(c))).map(c => c.name);
  const nivel: Nivel['nivel'] = tierras.length || gc.length > 3 ? '4' : gc.length || turnos.length > 1 ? '3' : '1-2';
  return { nivel, titulo: TITULOS[nivel], gameChangers: gc, turnosExtra: turnos, tierras };
}
