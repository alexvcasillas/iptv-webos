// Raw shapes returned by the Xtream Codes player_api.php (fields observed in the spike).
export interface RawCategory { category_id: string; category_name: string; parent_id: number | string }

export interface RawVod {
  num: number; name: string; stream_type: string; stream_id: number; tmdb_id?: string | number | null;
  stream_icon?: string | null; rating?: string | number | null; rating_5based?: number | string | null;
  added?: string | number | null; is_adult?: string | number | null; category_id: string;
  container_extension?: string | null;
}

export interface RawSeries {
  num: number; name: string; series_id: number; tmdb_id?: string | number | null; cover?: string | null;
  plot?: string | null; cast?: string | null; director?: string | null; genre?: string | null;
  releaseDate?: string | null; last_modified?: string | number | null; rating?: string | number | null;
  backdrop_path?: string[] | string | null; episode_run_time?: string | null; category_id: string;
}

export interface RawLive {
  num: number; name: string; stream_type: string; stream_id: number; stream_icon?: string | null;
  epg_channel_id?: string | null; added?: string | number | null; is_adult?: string | number | null; category_id: string;
}

export interface RawEpisode {
  id: string | number; episode_num: number | string; title?: string | null; container_extension?: string | null;
  info?: { duration_secs?: number | string; [k: string]: unknown } | null; season?: number | string;
}

export interface RawSeriesInfo {
  seasons?: unknown[];
  info?: { name?: string; cover?: string; plot?: string; backdrop_path?: string[] | string; [k: string]: unknown };
  episodes?: Record<string, RawEpisode[]> | RawEpisode[][] | null;
}

export interface RawVodInfo {
  info?: { [k: string]: unknown };
  movie_data?: { stream_id?: number; container_extension?: string; [k: string]: unknown };
}

export interface RawLists {
  vodCategories: RawCategory[]; vod: RawVod[];
  seriesCategories: RawCategory[]; series: RawSeries[];
  liveCategories: RawCategory[]; live: RawLive[];
}
