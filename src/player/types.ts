export type PlaySource =
  | { kind: 'movie'; movieId: number; ext: string; workKey: string; restart?: boolean }
  | { kind: 'episode'; episodeId: number; ext: string; seriesId: number; season: number; episode: number; restart?: boolean }
  | { kind: 'live'; channelId: number };
