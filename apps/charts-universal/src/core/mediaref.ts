import { fromJson } from "@bufbuild/protobuf";
import {
  fromProtoBatchItemResult,
  MAX_BATCH_MEDIA_KEYS,
  type MediaDocument,
  type MediaQueryItem,
  proto,
} from "@media-ref/client";
import { chunk } from "es-toolkit";
import { Fetch } from "../libs/fetch";
import { Logger } from "../libs/logger";
import { storage, TTL_1_DAY, TTL_2_HOURS, TTL_7_DAYS } from "../libs/storage";
import type { ChartMediaType, ChartPlatform, RawChartItem, ResolvedTmdbRef } from "./types";

const BATCH_GET_MEDIA_URL = "https://api.mediaref.org/mediaref.v1.MediaService/BatchGetMedia";
const CREATE_CHANGE_REQUEST_URL = "https://api.mediaref.org/mediaref.v1.ChangeRequestService/CreateChangeRequest";
/** Widget.http timeout, in seconds. */
const LOOKUP_TIMEOUT_SECONDS = 4;
const REPORT_TIMEOUT_SECONDS = 3;

const PLATFORM_ENUM: Record<ChartPlatform, string> = {
  tencent: "PLATFORM_TENCENT",
  iqiyi: "PLATFORM_IQIYI",
  youku: "PLATFORM_YOUKU",
  bilibili: "PLATFORM_BILIBILI",
  mgtv: "PLATFORM_MGTV",
};

const logger = new Logger("MediaRef");

type CachedMediaRefResult = { found: true; mediaType: ChartMediaType; tmdbId: number } | { found: false };

export interface MediaRefBatchLookupResult {
  resolved: Map<string, ResolvedTmdbRef>;
  /** 明确在 MediaRef 未命中的条目 key（不含网络/服务端异常条目），用于判断是否可上报线索。 */
  missedKeys: Set<string>;
}

export interface MediaRefChartLead {
  platform: ChartPlatform;
  nativeId: string;
  mediaType: ChartMediaType;
  tmdbId: number;
  /** 剧集必须提供明确季号；电影忽略。 */
  season?: number | null;
}

function parseTmdbNativeId(nativeId: string, fallbackType: ChartMediaType): ResolvedTmdbRef | null {
  const trimmed = nativeId.trim();
  const typedMatch = /^(movie|tv):(\d+)$/i.exec(trimmed);
  if (typedMatch) {
    const tmdbId = Number(typedMatch[2]);
    if (Number.isSafeInteger(tmdbId) && tmdbId > 0) {
      return {
        mediaType: typedMatch[1].toLowerCase() as ChartMediaType,
        tmdbId,
      };
    }
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const tmdbId = Number(trimmed);
    if (Number.isSafeInteger(tmdbId) && tmdbId > 0) {
      return { mediaType: fallbackType, tmdbId };
    }
  }
  return null;
}

function extractTmdbRef(doc: MediaDocument): ResolvedTmdbRef | null {
  const fallbackType: ChartMediaType = doc.media.type === "movie" ? "movie" : "tv";

  for (const ext of doc.externalIds) {
    if (ext.namespace === "tmdb") {
      const parsed = parseTmdbNativeId(ext.nativeId, fallbackType);
      if (parsed) return parsed;
    }
  }

  for (const assoc of doc.associations) {
    if (assoc.namespace === "tmdb" && assoc.status !== "delisted") {
      const parsed = parseTmdbNativeId(assoc.nativeId, fallbackType);
      if (parsed) return parsed;
    }
  }

  return null;
}

function pickBestMediaItem(items: readonly MediaQueryItem[], preferredType?: ChartMediaType): ResolvedTmdbRef | null {
  if (!items.length) return null;
  if (preferredType) {
    for (const item of items) {
      if (item.document.media.type === preferredType) {
        const ref = extractTmdbRef(item.document);
        if (ref) return ref;
      }
    }
  }
  for (const item of items) {
    const ref = extractTmdbRef(item.document);
    if (ref) return ref;
  }
  return null;
}

function cacheKey(platform: ChartPlatform, nativeId: string): string {
  return `charts:mediaref:${platform}:${nativeId}`;
}

/**
 * 批量用 MediaRef 按平台作品 ID 反查 TMDB 引用。
 * 没配 key、未命中或出错都静默降级，调用方回退到 TMDB 标题搜索。
 */
export async function batchLookupMediaRefTmdb(
  items: readonly RawChartItem[],
  apiKey: string,
): Promise<MediaRefBatchLookupResult> {
  const resolved = new Map<string, ResolvedTmdbRef>();
  const missedKeys = new Set<string>();
  if (!apiKey || !items.length) return { resolved, missedKeys };

  const uniqueItems = new Map<string, RawChartItem>();
  for (const item of items) {
    const key = `${item.platform}:${item.nativeId}`;
    if (!uniqueItems.has(key)) {
      uniqueItems.set(key, item);
    }
  }

  const uncached: RawChartItem[] = [];
  await Promise.all(
    [...uniqueItems.entries()].map(async ([key, item]) => {
      const cached = await storage.getJson<CachedMediaRefResult>(cacheKey(item.platform, item.nativeId));
      if (!cached) {
        uncached.push(item);
        return;
      }
      if (cached.found) {
        resolved.set(key, { mediaType: cached.mediaType, tmdbId: cached.tmdbId });
      } else {
        missedKeys.add(key);
      }
    }),
  );

  if (!uncached.length) return { resolved, missedKeys };

  const fetch = new Fetch();
  const batches = chunk(uncached, MAX_BATCH_MEDIA_KEYS);

  for (const batch of batches) {
    try {
      const response = await fetch.post(
        BATCH_GET_MEDIA_URL,
        {
          refs: batch.map((item) => ({
            platform: {
              platform: PLATFORM_ENUM[item.platform],
              nativeId: item.nativeId,
            },
          })),
          namespaceGroup: "NAMESPACE_GROUP_CATALOG",
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-API-Key": apiKey,
          },
          timeout: LOOKUP_TIMEOUT_SECONDS,
          successStatus: [200],
        },
      );

      const decoded = fromJson(proto.BatchGetMediaResponseSchema, response.data as never, {
        ignoreUnknownFields: true,
      });

      const returnedKeys = new Set<string>();
      for (const protoEntry of decoded.results) {
        const entry = fromProtoBatchItemResult(protoEntry);
        const key = entry.key;
        const source = uniqueItems.get(key);
        if (!source) continue;
        returnedKeys.add(key);

        if (entry.ok) {
          const tmdbRef = pickBestMediaItem(entry.items, source.mediaType);
          if (tmdbRef) {
            resolved.set(key, tmdbRef);
            storage.setJson(
              cacheKey(source.platform, source.nativeId),
              { found: true, mediaType: tmdbRef.mediaType, tmdbId: tmdbRef.tmdbId } satisfies CachedMediaRefResult,
              { ttl: TTL_1_DAY },
            );
            continue;
          }
        }

        missedKeys.add(key);
        storage.setJson(cacheKey(source.platform, source.nativeId), { found: false } satisfies CachedMediaRefResult, {
          ttl: TTL_2_HOURS,
        });
      }

      // 没出现在返回里的条目不缓存，避免局部缺失被误记为永久未找到。
      if (returnedKeys.size < batch.length) {
        logger.debug("BatchGetMedia returned partial results", {
          requested: batch.length,
          returned: returnedKeys.size,
        });
      }
    } catch (error) {
      logger.error("BatchGetMedia lookup failed", error instanceof Error ? error.message : error);
    }
  }

  return { resolved, missedKeys };
}

/**
 * 将 MediaRef 未命中但 TMDB 搜索高置信命中的平台映射作为变更单上报给 MediaRef，
 * 由证据门决定是否生效。成功缓存 7 天，失败缓存 2 小时，任何错误均不影响主流程返回。
 */
export async function reportChartMediaRefLeads(leads: readonly MediaRefChartLead[], apiKey: string): Promise<void> {
  if (!apiKey || !leads.length) return;

  const uniqueLeads = new Map<string, MediaRefChartLead>();
  for (const lead of leads) {
    if (!Number.isInteger(lead.tmdbId) || lead.tmdbId <= 0 || !lead.nativeId.trim()) continue;
    const isTv = lead.mediaType === "tv";
    if (
      isTv &&
      (lead.season === null || lead.season === undefined || !Number.isInteger(lead.season) || lead.season < 1)
    ) {
      continue;
    }
    const dedupeKey = `${lead.platform}:${lead.nativeId}:${lead.mediaType}:${lead.tmdbId}:${isTv ? lead.season : "-"}`;
    if (!uniqueLeads.has(dedupeKey)) {
      uniqueLeads.set(dedupeKey, lead);
    }
  }

  if (!uniqueLeads.size) return;

  const fetch = new Fetch();
  await Promise.all(
    [...uniqueLeads.entries()].map(async ([dedupeKey, lead]) => {
      const leadCacheKey = `charts:mediaref:lead:${dedupeKey}`;
      try {
        if (await storage.getJson(leadCacheKey)) return;
        const isTv = lead.mediaType === "tv";
        const target = {
          tmdb: {
            type: isTv ? "MEDIA_TYPE_TV" : "MEDIA_TYPE_MOVIE",
            id: lead.tmdbId,
          },
        };
        const segments = isTv ? [{ wholeSeason: { season: lead.season as number, baseline: "tmdb" } }] : [];

        await fetch.post(
          CREATE_CHANGE_REQUEST_URL,
          {
            target,
            namespace: lead.platform,
            nativeId: lead.nativeId,
            variantDescription: "原声",
            setDefaultVariant: true,
            segments,
          },
          {
            headers: {
              "Content-Type": "application/json",
              "X-API-Key": apiKey,
            },
            timeout: REPORT_TIMEOUT_SECONDS,
            successStatus: [200],
          },
        );
        storage.setJson(leadCacheKey, true, { ttl: TTL_7_DAYS });
      } catch (error) {
        storage.setJson(leadCacheKey, true, { ttl: TTL_2_HOURS });
        logger.error(
          "MediaRef lead report failed",
          `${lead.platform}:${lead.nativeId}`,
          error instanceof Error ? error.message : error,
        );
      }
    }),
  );
}
