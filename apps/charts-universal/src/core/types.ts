export type ChartPlatform = "tencent" | "youku" | "iqiyi" | "mgtv" | "bilibili";

export type ChartMediaType = "movie" | "tv";

export interface RawChartItem {
  platform: ChartPlatform;
  /** 平台侧合集/作品 ID（如腾讯视频 cid）。 */
  nativeId: string;
  /** 平台展示标题。 */
  title: string;
  /** 平台副标题 / 看点。 */
  subtitle?: string;
  /** 平台简介 / 推荐理由。 */
  description?: string;
  /** 根据频道或平台 VideoType 推断的媒体类型；不确定时留空。 */
  mediaType?: ChartMediaType;
  /** 纪录片等可能同时存在电影/剧集条目的频道，允许按 tv 搜索未命中时回退 movie。 */
  allowMovieFallback?: boolean;
  /** 榜单名次（从 1 开始）。 */
  rank?: number;
  /** 平台竖版海报地址。 */
  posterUrl?: string;
  /** 平台横版封面地址。 */
  backdropUrl?: string;
  /** 上映/播出日期或年份（如 "2026-10-10" 或 "2026"）。 */
  releaseDate?: string;
  /** 平台评分。 */
  rating?: number | string;
  /** 题材/标签。 */
  genreTitle?: string;
}

export interface ResolvedTmdbRef {
  mediaType: ChartMediaType;
  tmdbId: number;
}

export interface TmdbMediaMeta {
  id: number;
  mediaType: ChartMediaType;
  title?: string;
  posterPath?: string;
  backdropPath?: string;
  releaseDate?: string;
  rating?: number;
  description?: string;
  genreTitle?: string;
}
