import { Logger } from "../libs/logger";
import { storage, TTL_1_DAY, TTL_2_HOURS } from "../libs/storage";
import { z } from "../libs/zod";
import type { ChartMediaType, RawChartItem, ResolvedTmdbRef, TmdbMediaMeta } from "./types";

const logger = new Logger("TMDB");

const tmdbDetailSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  name: z.string().optional(),
  poster_path: z.string().nullish(),
  backdrop_path: z.string().nullish(),
  release_date: z.string().nullish(),
  first_air_date: z.string().nullish(),
  vote_average: z.number().nullish(),
  overview: z.string().nullish(),
  genres: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
});

const tmdbSearchResultSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  name: z.string().optional(),
  original_title: z.string().optional(),
  original_name: z.string().optional(),
  original_language: z.string().nullish(),
  origin_country: z.array(z.string()).optional(),
  poster_path: z.string().nullish(),
  backdrop_path: z.string().nullish(),
  release_date: z.string().nullish(),
  first_air_date: z.string().nullish(),
  vote_average: z.number().nullish(),
  overview: z.string().nullish(),
  popularity: z.number().nullish(),
});

const tmdbSearchResponseSchema = z.object({
  results: z.array(tmdbSearchResultSchema).default([]),
});

type TmdbSearchCandidate = z.infer<typeof tmdbSearchResultSchema>;

export interface TmdbSearchMatch {
  meta: TmdbMediaMeta;
  /** 精确唯一命中（或精确标题+年份唯一命中），可用于回流 MediaRef 线索。 */
  highConfidence: boolean;
  /** 剧集推断出的 TMDB 季号；无法确定季号（如年番/特别篇）时为 null。 */
  inferredSeason: number | null;
}

type CachedSearchResult = { found: true; match: TmdbSearchMatch } | { found: false };

const CJK_RE = /[\u3400-\u9fff]/;

const CHINESE_NUMERALS: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function parseChineseOrArabicPositiveInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 1 && n <= 99 ? n : null;
  }
  if (trimmed in CHINESE_NUMERALS) {
    return CHINESE_NUMERALS[trimmed];
  }
  if (trimmed.length === 2 && trimmed[0] === "十" && trimmed[1] in CHINESE_NUMERALS) {
    return 10 + CHINESE_NUMERALS[trimmed[1]];
  }
  if (trimmed.length === 2 && trimmed[1] === "十" && trimmed[0] in CHINESE_NUMERALS) {
    return CHINESE_NUMERALS[trimmed[0]] * 10;
  }
  if (trimmed.length === 3 && trimmed[1] === "十" && trimmed[0] in CHINESE_NUMERALS && trimmed[2] in CHINESE_NUMERALS) {
    return CHINESE_NUMERALS[trimmed[0]] * 10 + CHINESE_NUMERALS[trimmed[2]];
  }
  return null;
}

export function normalizeTitle(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[\s·•・:：!！?？,，.。、'"“”‘’\-—–_~～()（）[\]【】《》「」『』]/g, "");
}

function stripBracketNoise(title: string): string {
  return title
    .replace(
      /\s*[[【(（][^\]】)）]*(?:版|语|配音|独播|限免|会员|纯享|加更|精编|4k|hd|抢先|未删减|彩蛋|特辑)[^\]】)）]*[\]】)）]/gi,
      "",
    )
    .replace(/\s*(?:首播|独播|普通话版|国语版|粤语版|完整版|未删减版)$/gi, "")
    .trim();
}

export interface TitleQueryVariant {
  query: string;
  strippedSeason: boolean;
  /** 本变体对应的明确季号；若剥离的是年番/特别篇/子篇章则为 null。 */
  inferredSeason: number | null;
}

/**
 * 为国内视频平台标题生成 TMDB 搜索候选词：
 * 先保留清理标签后的完整标题，再逐步去掉季数/年番/特别篇等后缀，便于匹配 TMDB 主条目。
 */
export function buildTitleQueries(rawTitle: string): TitleQueryVariant[] {
  const variants: TitleQueryVariant[] = [];
  const seen = new Set<string>();

  const push = (query: string, strippedSeason: boolean, inferredSeason: number | null) => {
    const trimmed = query.trim();
    const norm = normalizeTitle(trimmed);
    if (!trimmed || !norm || seen.has(norm)) return;
    seen.add(norm);
    variants.push({ query: trimmed, strippedSeason, inferredSeason });
  };

  const cleaned = stripBracketNoise(rawTitle);
  const hasAmbiguousEdition = /(?:年番|特别篇|番外篇|剧场版|\bSP\b|\bOVA\b|[·•・:：]\s*[^·•・:：]+篇$)/i.test(cleaned);
  const explicitSeasonMatch = /第\s*([0-9一二三四五六七八九十百零两]+)\s*[季部辑]/i.exec(cleaned);
  const explicitSeason = explicitSeasonMatch ? parseChineseOrArabicPositiveInt(explicitSeasonMatch[1]) : null;

  push(cleaned, false, hasAmbiguousEdition ? null : (explicitSeason ?? 1));

  const withoutSeasonWord = cleaned
    .replace(/\s*第\s*[0-9一二三四五六七八九十百零两]+\s*[季部辑期话回篇].*$/i, "")
    .replace(/\s*(?:年番|特别篇|番外篇|剧场版|SP|OVA)(?:\s*[0-9一二三四五六七八九十]+)?$/i, "")
    .trim();
  push(withoutSeasonWord, true, hasAmbiguousEdition ? null : explicitSeason);

  const withoutSubArc = withoutSeasonWord.replace(/[·•・:：]\s*[^·•・:：]+篇$/, "").trim();
  push(withoutSubArc, true, null);

  // 处理 "爱情公寓3"、"现在就出发4"、"萌鸡小队7" 这类末尾紧跟阿拉伯季号的标题
  const trailingDigitMatch = /^(.{2,}?[\u3400-\u9fff])\s*([1-9][0-9]?)$/.exec(withoutSubArc);
  if (trailingDigitMatch) {
    const trailingSeason = Number(trailingDigitMatch[2]);
    push(
      trailingDigitMatch[1],
      true,
      !hasAmbiguousEdition && Number.isSafeInteger(trailingSeason) && trailingSeason >= 1 ? trailingSeason : null,
    );
  }

  return variants;
}

function extractYear(date?: string | null): number | null {
  if (!date) return null;
  const match = /^(\d{4})/.exec(date.trim());
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isSafeInteger(year) ? year : null;
}

function formatRating(voteAverage?: number | null): number | undefined {
  if (typeof voteAverage !== "number" || !Number.isFinite(voteAverage) || voteAverage <= 0) {
    return undefined;
  }
  return Number(voteAverage.toFixed(1));
}

function candidateToMeta(candidate: TmdbSearchCandidate, mediaType: ChartMediaType): TmdbMediaMeta {
  return {
    id: candidate.id,
    mediaType,
    title: (candidate.title ?? candidate.name)?.trim() || undefined,
    posterPath: candidate.poster_path ?? undefined,
    backdropPath: candidate.backdrop_path ?? undefined,
    releaseDate: (candidate.release_date ?? candidate.first_air_date)?.trim() || undefined,
    rating: formatRating(candidate.vote_average),
    description: candidate.overview?.trim() || undefined,
  };
}

interface ScoredCandidate {
  candidate: TmdbSearchCandidate;
  meta: TmdbMediaMeta;
  score: number;
  exactYearMatch: boolean;
}

function scoreCandidate(
  candidate: TmdbSearchCandidate,
  normalizedTarget: string,
  mediaType: ChartMediaType,
  itemYear: number | null,
  strippedSeason: boolean,
  hasCjkTitle: boolean,
): ScoredCandidate | null {
  if (!Number.isSafeInteger(candidate.id) || candidate.id <= 0) return null;

  const names = [candidate.title, candidate.name, candidate.original_title, candidate.original_name]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map(normalizeTitle);

  if (!names.includes(normalizedTarget)) return null;

  const candidateYear = extractYear(candidate.release_date ?? candidate.first_air_date);
  let score = strippedSeason ? 80 : 100;
  let exactYearMatch = false;

  if (itemYear !== null && candidateYear !== null) {
    const diff = Math.abs(candidateYear - itemYear);
    if (diff === 0) exactYearMatch = true;
    if (mediaType === "movie") {
      if (diff === 0) score += 25;
      else if (diff === 1) score += 12;
      else if (diff > 2 && !strippedSeason) return null;
    } else if (strippedSeason) {
      // 多季剧的 TMDB 首播年通常早于最新一季播出年
      if (candidateYear > itemYear + 1) return null;
      if (diff === 0) score += 10;
    } else {
      if (diff === 0) score += 20;
      else if (diff === 1) score += 10;
    }
  }

  if (hasCjkTitle) {
    const isChineseOrigin =
      candidate.original_language === "zh" ||
      candidate.original_language === "cn" ||
      candidate.origin_country?.some((code) => code === "CN" || code === "TW" || code === "HK");
    if (isChineseOrigin) score += 15;
  }

  if (candidate.poster_path) score += 5;
  if (typeof candidate.popularity === "number" && candidate.popularity > 0) {
    score += Math.min(10, Math.log10(candidate.popularity + 1) * 3);
  }

  return {
    candidate,
    meta: candidateToMeta(candidate, mediaType),
    score,
    exactYearMatch,
  };
}

export async function fetchTmdbDetail(ref: ResolvedTmdbRef, language: string): Promise<TmdbMediaMeta> {
  const key = `charts:tmdb:detail:${ref.mediaType}:${ref.tmdbId}:${language}`;
  const cached = await storage.getJson<TmdbMediaMeta>(key);
  if (cached) return cached;

  try {
    const raw = await Widget.tmdb.get(`${ref.mediaType}/${ref.tmdbId}`, {
      params: { language },
    });
    const parsed = tmdbDetailSchema.safeParse(raw);
    if (!parsed.success) {
      return { id: ref.tmdbId, mediaType: ref.mediaType };
    }
    const detail = parsed.data;
    const meta: TmdbMediaMeta = {
      id: detail.id,
      mediaType: ref.mediaType,
      title: (detail.title ?? detail.name)?.trim() || undefined,
      posterPath: detail.poster_path ?? undefined,
      backdropPath: detail.backdrop_path ?? undefined,
      releaseDate: (detail.release_date ?? detail.first_air_date)?.trim() || undefined,
      rating: formatRating(detail.vote_average),
      description: detail.overview?.trim() || undefined,
      genreTitle:
        detail.genres
          ?.map((g) => g.name)
          .filter(Boolean)
          .join(" / ") || undefined,
    };
    storage.setJson(key, meta, { ttl: TTL_1_DAY });
    return meta;
  } catch (error) {
    logger.warn(
      "TMDB detail fetch failed",
      `${ref.mediaType}/${ref.tmdbId}`,
      error instanceof Error ? error.message : error,
    );
    return { id: ref.tmdbId, mediaType: ref.mediaType };
  }
}

export async function searchTmdbByItem(item: RawChartItem, language: string): Promise<TmdbSearchMatch | null> {
  const key = `charts:tmdb:search:${item.platform}:${item.nativeId}:${language}`;
  const cached = await storage.getJson<CachedSearchResult>(key);
  if (cached) {
    return cached.found ? cached.match : null;
  }

  const queries = buildTitleQueries(item.title);
  if (!queries.length) return null;

  const mediaTypes: ChartMediaType[] =
    item.mediaType === "movie"
      ? ["movie"]
      : item.mediaType === "tv"
        ? item.allowMovieFallback
          ? ["tv", "movie"]
          : ["tv"]
        : ["tv", "movie"];

  const itemYear = extractYear(item.releaseDate);
  const hasCjkTitle = CJK_RE.test(item.title);

  let best: { match: TmdbSearchMatch; score: number } | null = null;
  let hadTransportError = false;

  for (const mediaType of mediaTypes) {
    for (const variant of queries) {
      const normalizedTarget = normalizeTitle(variant.query);
      try {
        const raw = await Widget.tmdb.get(`search/${mediaType}`, {
          params: {
            query: variant.query,
            language,
            include_adult: "false",
          },
        });
        const parsed = tmdbSearchResponseSchema.safeParse(raw);
        if (!parsed.success) continue;

        const matches: ScoredCandidate[] = [];
        for (const candidate of parsed.data.results) {
          const scored = scoreCandidate(
            candidate,
            normalizedTarget,
            mediaType,
            itemYear,
            variant.strippedSeason,
            hasCjkTitle,
          );
          if (scored) matches.push(scored);
        }

        if (matches.length) {
          matches.sort((a, b) => b.score - a.score);
          const top = matches[0];
          const exactYearMatches = matches.filter((m) => m.exactYearMatch);
          const highConfidence = matches.length === 1 || (top.exactYearMatch && exactYearMatches.length === 1);
          const inferredSeason = mediaType === "tv" ? variant.inferredSeason : null;

          if (!best || top.score > best.score) {
            best = {
              score: top.score,
              match: {
                meta: top.meta,
                highConfidence,
                inferredSeason,
              },
            };
          }
        }

        // 精确未去季标题已高置信命中，无需再尝试更宽泛的后缀截断查询
        if (best && !variant.strippedSeason) {
          break;
        }
      } catch (error) {
        hadTransportError = true;
        logger.warn("TMDB search failed", variant.query, error instanceof Error ? error.message : error);
      }
    }
    if (best) break;
  }

  if (best) {
    storage.setJson(key, { found: true, match: best.match } satisfies CachedSearchResult, { ttl: TTL_1_DAY });
    return best.match;
  }

  if (!hadTransportError) {
    storage.setJson(key, { found: false } satisfies CachedSearchResult, { ttl: TTL_2_HOURS });
  }
  return null;
}
