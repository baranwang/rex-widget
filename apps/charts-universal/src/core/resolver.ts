import type { GlobalConfig } from "../libs/config";
import { storage, TTL_2_HOURS } from "../libs/storage";
import { batchLookupMediaRefTmdb, type MediaRefChartLead, reportChartMediaRefLeads } from "./mediaref";
import { fetchTmdbDetail, searchTmdbByItem } from "./tmdb";
import type { RawChartItem, TmdbMediaMeta } from "./types";

const MAX_CONCURRENCY = 6;
const DETAIL_CACHE_PREFIX = "charts:detail:";

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => run());
  await Promise.all(workers);
  return results;
}

function toTmdbVideoItem(item: RawChartItem, meta: TmdbMediaMeta): VideoItem {
  return {
    id: meta.id,
    type: "tmdb",
    mediaType: meta.mediaType,
    title: meta.title ?? item.title,
    ...(item.subtitle ? { subtitle: item.subtitle } : {}),
    ...(meta.posterPath || item.posterUrl ? { posterPath: meta.posterPath ?? item.posterUrl } : {}),
    ...(meta.backdropPath || item.backdropUrl ? { backdropPath: meta.backdropPath ?? item.backdropUrl } : {}),
    ...(meta.releaseDate || item.releaseDate ? { releaseDate: meta.releaseDate ?? item.releaseDate } : {}),
    ...(meta.rating !== undefined ? { rating: meta.rating } : item.rating !== undefined ? { rating: item.rating } : {}),
    ...(meta.description || item.description ? { description: meta.description ?? item.description } : {}),
    ...(meta.genreTitle || item.genreTitle ? { genreTitle: meta.genreTitle ?? item.genreTitle } : {}),
  };
}

function toFallbackVideoItem(item: RawChartItem): VideoItem {
  const link = `${item.platform}:${item.nativeId}`;
  const videoItem: VideoItem = {
    id: link,
    type: "url",
    link,
    mediaType: item.mediaType ?? "tv",
    title: item.title,
    ...(item.subtitle ? { subtitle: item.subtitle } : {}),
    ...(item.posterUrl ? { posterPath: item.posterUrl } : {}),
    ...(item.backdropUrl ? { backdropPath: item.backdropUrl } : {}),
    ...(item.posterUrl || item.backdropUrl ? { coverUrl: item.posterUrl ?? item.backdropUrl } : {}),
    ...(item.releaseDate ? { releaseDate: item.releaseDate } : {}),
    ...(item.rating !== undefined ? { rating: item.rating } : {}),
    ...(item.description ? { description: item.description } : {}),
    ...(item.genreTitle ? { genreTitle: item.genreTitle } : {}),
  };
  storage.setJson(`${DETAIL_CACHE_PREFIX}${link}`, videoItem, { ttl: TTL_2_HOURS });
  return videoItem;
}

export async function loadStoredFallbackDetail(link: string): Promise<VideoItem | null> {
  const trimmed = link.trim();
  if (!/^(?:tencent|youku|iqiyi|mgtv|bilibili):[a-zA-Z0-9_-]+$/.test(trimmed)) {
    throw new Error(`无法识别的详情链接: ${link}`);
  }
  return storage.getJson<VideoItem>(`${DETAIL_CACHE_PREFIX}${trimmed}`);
}

/**
 * 将任意平台的原始榜单条目批量转换为 Rex VideoItem 列表：
 * 1. MediaRef BatchGetMedia 按平台 ID 精确反查 TMDB ID，并用 TMDB 补齐海报/简介/评分；
 * 2. 未命中条目回退到 TMDB 标题搜索，并将高置信唯一命中的映射线索上报给 MediaRef；
 * 3. 仍未匹配到的条目按全局配置 skipUnmatched 决定过滤或以平台卡片保留。
 */
export async function resolveChartItems(rawItems: readonly RawChartItem[], config: GlobalConfig): Promise<VideoItem[]> {
  const validItems = rawItems.filter((item) => item.nativeId.trim() && item.title.trim());
  if (!validItems.length) return [];

  const { resolved: mediaRefMap, missedKeys } = await batchLookupMediaRefTmdb(validItems, config.mediaRefApiKey);
  const pendingLeads: MediaRefChartLead[] = [];

  const resolved = await mapWithConcurrency(validItems, MAX_CONCURRENCY, async (item): Promise<VideoItem | null> => {
    const key = `${item.platform}:${item.nativeId}`;
    const ref = mediaRefMap.get(key);
    if (ref) {
      const meta = await fetchTmdbDetail(ref, config.language);
      return toTmdbVideoItem(item, meta);
    }

    const searched = await searchTmdbByItem(item, config.language);
    if (searched) {
      if (config.mediaRefApiKey && missedKeys.has(key) && searched.highConfidence) {
        pendingLeads.push({
          platform: item.platform,
          nativeId: item.nativeId,
          mediaType: searched.meta.mediaType,
          tmdbId: searched.meta.id,
          season: searched.inferredSeason,
        });
      }
      return toTmdbVideoItem(item, searched.meta);
    }

    if (config.skipUnmatched) {
      return null;
    }

    return toFallbackVideoItem(item);
  });

  if (pendingLeads.length && config.mediaRefApiKey) {
    // Rex 不保证返回后还会跑完异步请求，所以返回前等待上报完成（单个请求带 3 秒超时且本地去重缓存）。
    await reportChartMediaRefLeads(pendingLeads, config.mediaRefApiKey);
  }

  // 同页多季条目（如“现在就出发 第4季”与“第3季”）可能映射到同一个 TMDB ID，按榜单顺序去重。
  const seenIds = new Set<string>();
  const output: VideoItem[] = [];
  for (const item of resolved) {
    if (!item) continue;
    const dedupeKey = `${item.type}:${item.mediaType ?? ""}:${item.id}`;
    if (seenIds.has(dedupeKey)) continue;
    seenIds.add(dedupeKey);
    output.push(item);
  }
  return output;
}
