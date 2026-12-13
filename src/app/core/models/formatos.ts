/** Reglas de construcción por formato (Comprehensive Rules de noviembre de 2026 y páginas de formatos de Wizards). */
export interface Formato {
  clave: string;
  nombre: string;
  /** Clave en legalities de Scryfall; null si no hay comprobación de legalidad. */
  legalidad: string | null;
  minimo: number;
  /** Máximo de cartas en el principal; null si no hay. */
  maximo: number | null;
  copias: number;
  banquillo: number;
  comandante: boolean;
  /** Resumen para el selector */
  resumen: string;
}

export const FORMATOS_MAZO: Formato[] = [
  { clave: 'commander', nombre: 'Commander', legalidad: 'commander', minimo: 100, maximo: 100, copias: 1, banquillo: 0, comandante: true, resumen: '100 cartas, una de cada, con comandante' },
  { clave: 'standard', nombre: 'Standard', legalidad: 'standard', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas de las ediciones recientes' },
  { clave: 'pioneer', nombre: 'Pioneer', legalidad: 'pioneer', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas desde Return to Ravnica' },
  { clave: 'modern', nombre: 'Modern', legalidad: 'modern', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas desde Eighth Edition' },
  { clave: 'legacy', nombre: 'Legacy', legalidad: 'legacy', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas de toda la historia' },
  { clave: 'vintage', nombre: 'Vintage', legalidad: 'vintage', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas, con lista de restringidas' },
  { clave: 'pauper', nombre: 'Pauper', legalidad: 'pauper', minimo: 60, maximo: null, copias: 4, banquillo: 15, comandante: false, resumen: '60 cartas, solo comunes' },
  { clave: 'brawl', nombre: 'Brawl', legalidad: 'brawl', minimo: 100, maximo: 100, copias: 1, banquillo: 0, comandante: true, resumen: '100 cartas con comandante, como en Arena' },
  { clave: 'standardbrawl', nombre: 'Standard Brawl', legalidad: 'standardbrawl', minimo: 60, maximo: 60, copias: 1, banquillo: 0, comandante: true, resumen: '60 cartas de Standard con comandante' },
  { clave: 'limitado', nombre: 'Limitado', legalidad: null, minimo: 40, maximo: null, copias: Infinity, banquillo: Infinity, comandante: false, resumen: '40 cartas de sobres o draft' },
  { clave: 'libre', nombre: 'Libre', legalidad: null, minimo: 0, maximo: null, copias: Infinity, banquillo: Infinity, comandante: false, resumen: 'Sin reglas: mazos de cocina o proxies' },
];

export function formato(clave?: string | null): Formato {
  return FORMATOS_MAZO.find(f => f.clave === clave) ?? FORMATOS_MAZO[FORMATOS_MAZO.length - 1];
}
