export type Acabado = 'normal' | 'foil' | 'etched';
export type Estado = 'MT' | 'NM' | 'EX' | 'GD' | 'LP' | 'PL' | 'PO';
export type Zona = 'principal' | 'banquillo' | 'comandante' | 'companero';
export type TipoAlbum = 'album' | 'deseos' | 'mazo';

/** Una línea de la colección: N copias iguales de una impresión. */
export interface Copia {
  id: number;
  scryfallId: string;
  albumId: number;
  cantidad: number;
  acabado: Acabado;
  estado: Estado;
  idioma: string;
  zona: Zona;
  nombre?: string;
  oracleId?: string;
  /** Nota corta en el mazo («entra por Atraxa»). */
  nota?: string | null;
  fechaAlta?: string;
}

export interface AlbumInfo {
  id: number;
  nombre: string;
  tipo: TipoAlbum;
  formato?: string;
  portada?: string;
  descripcion?: string;
  publico?: boolean;
  /** Álbum de cartas para cambiar: se comparte como lista de cambios. */
  cambio?: boolean;
  enlace?: string;
  numCartas: number;
}

export const ESTADOS: { valor: Estado; nombre: string }[] = [
  { valor: 'MT', nombre: 'Mint' },
  { valor: 'NM', nombre: 'Casi nueva' },
  { valor: 'EX', nombre: 'Excelente' },
  { valor: 'GD', nombre: 'Buena' },
  { valor: 'LP', nombre: 'Algo jugada' },
  { valor: 'PL', nombre: 'Jugada' },
  { valor: 'PO', nombre: 'Muy jugada' },
];

export const IDIOMAS: { valor: string; nombre: string }[] = [
  { valor: 'en', nombre: 'Inglés' }, { valor: 'es', nombre: 'Español' }, { valor: 'fr', nombre: 'Francés' },
  { valor: 'de', nombre: 'Alemán' }, { valor: 'it', nombre: 'Italiano' }, { valor: 'pt', nombre: 'Portugués' },
  { valor: 'ja', nombre: 'Japonés' }, { valor: 'ko', nombre: 'Coreano' }, { valor: 'ru', nombre: 'Ruso' },
  { valor: 'zhs', nombre: 'Chino simplificado' }, { valor: 'zht', nombre: 'Chino tradicional' }, { valor: 'ph', nombre: 'Phyrexiano' },
];

export const ACABADOS: Record<Acabado, string> = { normal: 'Normal', foil: 'Foil', etched: 'Etched' };

/** Precio en euros de una copia según su acabado; null si Scryfall no lo tiene. */
export function precio(carta: any, acabado: Acabado): number | null {
  const p = carta?.prices;
  if (!p) { return null; }
  const v = acabado === 'foil' ? p.eur_foil : acabado === 'etched' ? (p.eur_etched ?? p.eur_foil) : p.eur;
  return v ? +v : null;
}
