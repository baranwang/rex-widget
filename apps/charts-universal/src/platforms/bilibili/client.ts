import type { ChartMediaType, RawChartItem } from "../../core/types";
import { Fetch } from "../../libs/fetch";
import { TTL_5_MINUTES } from "../../libs/storage";
import {
  type BilibiliIndexItem,
  type BilibiliRankItem,
  bilibiliIndexResponseSchema,
  bilibiliRankResponseSchema,
} from "./schema";

const PGC_RANK_URL = "https://api.bilibili.com/pgc/season/rank/web/list";
const PGC_INDEX_URL = "https://api.bilibili.com/pgc/season/index/result";
const BILIBILI_PAGE_SIZE = 20;

const DEFAULT_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Origin: "https://www.bilibili.com",
  Referer: "https://www.bilibili.com/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
};

export type BilibiliChannelKey = "bangumi" | "guochuang" | "movie" | "tv" | "doco" | "variety";

export interface BilibiliChannelConfig {
  key: BilibiliChannelKey;
  title: string;
  seasonType: string;
  mediaType: ChartMediaType;
  allowMovieFallback?: boolean;
}

export const BILIBILI_CHANNELS: readonly BilibiliChannelConfig[] = [
  { key: "bangumi", title: "番剧", seasonType: "1", mediaType: "tv" },
  { key: "guochuang", title: "国创", seasonType: "4", mediaType: "tv" },
  { key: "movie", title: "电影", seasonType: "2", mediaType: "movie" },
  { key: "tv", title: "电视剧", seasonType: "5", mediaType: "tv" },
  { key: "doco", title: "纪录片", seasonType: "3", mediaType: "tv", allowMovieFallback: true },
  { key: "variety", title: "综艺", seasonType: "7", mediaType: "tv" },
] as const;

const DEFAULT_BILIBILI_CHANNEL: BilibiliChannelConfig = BILIBILI_CHANNELS[0];
const CHANNEL_MAP = new Map<string, BilibiliChannelConfig>(BILIBILI_CHANNELS.map((item) => [item.key, item]));

export function getBilibiliChannel(channel?: string): BilibiliChannelConfig {
  const key = String(channel ?? "").trim();
  return CHANNEL_MAP.get(key) ?? DEFAULT_BILIBILI_CHANNEL;
}

/**
 * 榜单 value 约定：
 * - `rank:<day>`：官方 PGC 排行榜（`pgc/season/rank/web/list`，约 100 条，客户端按 20 条分页）
 * - `index:<order>`：官方 PGC 索引排序榜（`pgc/season/index/result`，服务端分页）
 */
export const BILIBILI_CHARTS_BY_CHANNEL: Record<BilibiliChannelKey, readonly WidgetModuleParamOption[]> = {
  bangumi: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "追番榜", value: "index:3" },
    { title: "播放榜", value: "index:2" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "新番榜", value: "index:5" },
    { title: "更新榜", value: "index:0" },
  ],
  guochuang: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "追番榜", value: "index:3" },
    { title: "播放榜", value: "index:2" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "新番榜", value: "index:5" },
    { title: "更新榜", value: "index:0" },
  ],
  movie: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "播放榜", value: "index:2" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "新片榜", value: "index:6" },
    { title: "追看榜", value: "index:3" },
  ],
  tv: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "追剧榜", value: "index:3" },
    { title: "播放榜", value: "index:2" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "新剧榜", value: "index:6" },
    { title: "更新榜", value: "index:0" },
  ],
  doco: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "播放榜", value: "index:2" },
    { title: "追剧榜", value: "index:3" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "新片榜", value: "index:6" },
    { title: "更新榜", value: "index:0" },
  ],
  variety: [
    { title: "热播榜（3日）", value: "rank:3" },
    { title: "周榜（7日）", value: "rank:7" },
    { title: "播放榜", value: "index:2" },
    { title: "追看榜", value: "index:3" },
    { title: "高分榜", value: "index:4" },
    { title: "弹幕榜", value: "index:1" },
    { title: "更新榜", value: "index:0" },
  ],
};

export function resolveBilibiliChart(channelKey: BilibiliChannelKey, chart?: string): WidgetModuleParamOption {
  const options = BILIBILI_CHARTS_BY_CHANNEL[channelKey];
  const trimmed = String(chart ?? "").trim();
  return options.find((opt) => opt.value === trimmed) ?? options[0];
}

function normalizeImageUrl(url?: string): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://")) return `https://${trimmed.slice("http://".length)}`;
  return trimmed;
}

/** 将 B 站评分文本（如 "9.8分" / "9.6"）解析为数值。 */
export function parseBilibiliRating(raw?: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?)/.exec(String(raw ?? "").trim());
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** 从 B 站 `index_show`（如 "2026-08-11上映" / "2022年6月30日上映"）提取标准日期。 */
export function parseBilibiliReleaseDate(indexShow?: string): string | undefined {
  const text = String(indexShow ?? "").trim();
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  if (isoMatch) return isoMatch[1];

  const cnMatch = /^(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(text);
  if (cnMatch) {
    return `${cnMatch[1]}-${cnMatch[2].padStart(2, "0")}-${cnMatch[3].padStart(2, "0")}`;
  }
  return undefined;
}

function toSeasonNativeId(seasonId: string): string {
  const trimmed = seasonId.trim();
  if (!trimmed) return "";
  return /^ss\d+$/i.test(trimmed) ? trimmed.toLowerCase() : `ss${trimmed}`;
}

function formatBilibiliPlayCount(iconText?: string, view?: number): string | undefined {
  const trimmed = iconText?.trim();
  if (trimmed) {
    return trimmed.endsWith("播放") ? trimmed : `${trimmed}播放`;
  }
  if (typeof view === "number" && Number.isFinite(view) && view > 0) {
    if (view >= 100_000_000) return `${(view / 100_000_000).toFixed(1)}亿播放`;
    if (view >= 10_000) return `${(view / 10_000).toFixed(1)}万播放`;
    return `${Math.round(view)}播放`;
  }
  return undefined;
}

function rankItemToRawItem(item: BilibiliRankItem, rank: number, channel: BilibiliChannelConfig): RawChartItem | null {
  const nativeId = toSeasonNativeId(item.season_id);
  const title = item.title.trim();
  if (!nativeId || !title) return null;

  const indexShow = item.new_ep?.index_show?.trim() || "";
  const releaseDate = parseBilibiliReleaseDate(indexShow);
  const rating = parseBilibiliRating(item.rating);
  const ratingLabel = rating !== undefined ? `${rating}分` : undefined;
  const playLabel = formatBilibiliPlayCount(item.icon_font?.text, item.stat?.view);
  const subtitle = [ratingLabel, playLabel].filter(Boolean).join(" · ") || undefined;
  const posterUrl = normalizeImageUrl(item.cover);
  const backdropUrl = normalizeImageUrl(item.ss_horizontal_cover || item.new_ep?.cover);

  return {
    platform: "bilibili",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    mediaType: channel.mediaType,
    ...(channel.allowMovieFallback ? { allowMovieFallback: true } : {}),
    rank: item.rank && item.rank > 0 ? item.rank : rank,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(releaseDate ? { releaseDate } : {}),
    ...(rating !== undefined ? { rating } : {}),
  };
}

function indexItemToRawItem(
  item: BilibiliIndexItem,
  rank: number,
  channel: BilibiliChannelConfig,
): RawChartItem | null {
  const nativeId = toSeasonNativeId(item.season_id);
  const title = item.title.trim();
  if (!nativeId || !title) return null;

  const indexShow = item.index_show.trim();
  const releaseDate = parseBilibiliReleaseDate(indexShow);
  const rating = parseBilibiliRating(item.score);
  const description = item.subTitle.trim() || undefined;
  const orderLabel = item.order.trim() || undefined;
  const subtitle = description || orderLabel || (rating !== undefined ? `${rating}分` : undefined) || undefined;
  const posterUrl = normalizeImageUrl(item.cover);
  const backdropUrl = normalizeImageUrl(item.first_ep?.cover);

  return {
    platform: "bilibili",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    mediaType: channel.mediaType,
    ...(channel.allowMovieFallback ? { allowMovieFallback: true } : {}),
    rank,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(releaseDate ? { releaseDate } : {}),
    ...(rating !== undefined ? { rating } : {}),
  };
}

export class BilibiliChartClient {
  private readonly fetch = new Fetch({ headers: DEFAULT_HEADERS });

  private async fetchPgcRank(channel: BilibiliChannelConfig, day: string, page: number): Promise<RawChartItem[]> {
    const response = await this.fetch.get(PGC_RANK_URL, {
      params: {
        day,
        season_type: channel.seasonType,
      },
      schema: bilibiliRankResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:bilibili:rank:${channel.seasonType}:${day}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const list = response.data?.data?.list ?? [];
    const start = (page - 1) * BILIBILI_PAGE_SIZE;
    if (start >= list.length) return [];

    const slice = list.slice(start, start + BILIBILI_PAGE_SIZE);
    const results: RawChartItem[] = [];
    for (let i = 0; i < slice.length; i += 1) {
      const mapped = rankItemToRawItem(slice[i], start + i + 1, channel);
      if (mapped) results.push(mapped);
    }
    return results;
  }

  private async fetchPgcIndex(channel: BilibiliChannelConfig, order: string, page: number): Promise<RawChartItem[]> {
    const response = await this.fetch.get(PGC_INDEX_URL, {
      params: {
        st: channel.seasonType,
        season_type: channel.seasonType,
        type: "1",
        order,
        sort: "0",
        page: String(page),
        pagesize: String(BILIBILI_PAGE_SIZE),
        season_version: "-1",
        spoken_language_type: "-1",
        area: "-1",
        is_finish: "-1",
        copyright: "-1",
        season_status: "-1",
        season_month: "-1",
        year: "-1",
        style_id: "-1",
      },
      schema: bilibiliIndexResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:bilibili:index:${channel.seasonType}:${order}:${page}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const list = response.data?.data?.list ?? [];
    const results: RawChartItem[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const rank = (page - 1) * BILIBILI_PAGE_SIZE + i + 1;
      const mapped = indexItemToRawItem(list[i], rank, channel);
      if (mapped) results.push(mapped);
    }
    return results;
  }

  async fetchChart(channelKey: BilibiliChannelKey, chartValue: string, page: number): Promise<RawChartItem[]> {
    const channel = getBilibiliChannel(channelKey);
    const chartOption = resolveBilibiliChart(channel.key, chartValue);
    const [mode, param] = chartOption.value.split(":");

    if (mode === "index") {
      return this.fetchPgcIndex(channel, param || "2", page);
    }
    return this.fetchPgcRank(channel, param || "3", page);
  }
}
