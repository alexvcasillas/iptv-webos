export type Quality = '4k' | 'hd' | 'latino' | 'cam';

export interface Category { id: string; name: string; kind: 'movie' | 'series' | 'live' }

export interface Movie {
  kind: 'movie'; id: number; name: string; title: string; year: number | null; key: string;
  poster: string | null; categoryId: string; tmdbId: number | null; ext: string; added: number;
  rating: number | null; quality: Quality;
}

export interface Series {
  kind: 'series'; id: number; name: string; title: string; year: number | null; key: string;
  poster: string | null; backdrop: string | null; categoryId: string; tmdbId: number | null;
  plot: string | null; genre: string | null; added: number; rating: number | null;
}

export interface Channel { kind: 'live'; id: number; name: string; key: string; logo: string | null; categoryId: string; num: number }

export interface Catalog {
  fetchedAt: number; categories: Category[]; movies: Movie[]; series: Series[]; channels: Channel[]; sagaCategoryIds: string[];
}

export interface Work { key: string; best: Movie; versions: Movie[] }
