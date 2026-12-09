import { createScraperRegistry, type EpisodeMatchContext, type ScraperProviderMap } from "@rexnow/scraper-kit";
import { isEqual, sortBy, uniqWith } from "es-toolkit";
import { DEFAULT_COLOR_INT, MediaType } from "../libs/constants";
import { QihooMatcher } from "../matchers/360kan";
import type {
  BaseScraper,
  ProviderCommentItem,
  ProviderDramaInfo,
  ProviderEpisodeInfo,
  ProviderSegmentInfo,
} from "./base";
import { type GlobalParamsConfig, globalParamsConfigSchema } from "./config";

/**
 * 低于这个数不显示点赞数：实测各平台一个分段里大半弹幕只有个位数的赞，全标上会满屏「👍1」「👍3」；
 * 10 赞及以上在腾讯约占一个 30 秒分段的 5%~10%，接近腾讯播放器自己挑出来标赞的比例。
 */
export const MIN_LIKE_COUNT_TO_SHOW = 10;

/** 跟腾讯播放器一样把点赞数接在弹幕后面，上万的缩成「x.x万」免得太长。 */
export function formatLikeCount(likeCount: number) {
  if (likeCount >= 10000) {
    return `👍${Number((likeCount / 10000).toFixed(1))}万`;
  }
  return `👍${likeCount}`;
}

export type GetEpisodeParam = {
  provider: string;
  idString: string;
  episodeNumber?: number;
  episodeName?: string;
  airDate?: string;
  /** 不按集号挑，返回合集的全部分集。 */
  listAll?: boolean;
};

export class Scraper {
  private scrapers: BaseScraper[] = [];

  private globalParams: GlobalParamsConfig = {} as GlobalParamsConfig;

  private _scraperMap: ScraperProviderMap;

  constructor() {
    const registry = createScraperRegistry();
    this.scrapers = registry.scrapers;
    this._scraperMap = registry.scraperMap;
  }

  get scraperMap(): ScraperProviderMap {
    return this._scraperMap;
  }

  private async getSegmentsByProvider(provider: string, idString: string): Promise<ProviderSegmentInfo[]> {
    const scraper = this.scraperMap[provider];
    if (!scraper) return [];
    let segments = await scraper.getSegments(idString);
    segments = sortBy(segments, ["startTime"]);
    return segments;
  }

  private findSegmentAtTime(segments: ProviderSegmentInfo[], time: number): ProviderSegmentInfo | null {
    if (!segments.length) return null;
    let low = 0;
    let high = segments.length - 1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      const midStart = segments[mid].startTime;
      if (midStart <= time) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const idx = high;
    if (idx < 0) return null;
    return segments[idx] ?? null;
  }

  private async getSegmentWithTime(
    segmentTime = 0,
    ...args: { provider: string; idString: string }[]
  ): Promise<CommentItem[]> {
    const tasks = args.map(async ({ provider, idString }) => {
      try {
        const segments = await this.getSegmentsByProvider(provider, idString);
        if (!segments.length) return null;
        const hit = this.findSegmentAtTime(segments, segmentTime);
        if (!hit) return null;

        const scraper = this.scraperMap[provider];
        if (!scraper) return null;

        const comments = await scraper.getComments(idString, hit.segmentId);
        if (!comments?.length) return null;

        return { provider, comments };
      } catch {
        return null;
      }
    });

    const settled = await Promise.all(tasks);
    const contentMap = new Map<
      string,
      { item: ProviderCommentItem; count: number; likeCount: number; provider: string }
    >();
    for (const result of settled) {
      if (!result?.comments?.length) continue;

      for (const comment of result.comments) {
        if (!comment) continue;

        let key = "";
        if (this.globalParams.global.content.aggregation) {
          key = [comment.mode, comment.color, comment.content].join("___");
        } else {
          key = comment.id ?? Math.random().toString();
        }

        const existing = contentMap.get(key);
        if (!existing) {
          contentMap.set(key, {
            item: comment,
            count: 1,
            likeCount: comment.likeCount ?? 0,
            provider: result.provider,
          });
        } else {
          if (comment.timestamp < existing.item.timestamp) {
            existing.item = comment;
          }
          existing.count += 1;
          // 聚合时点赞数取最大：显示的是某一条真实弹幕在平台上的赞数，热度已经由「× N」体现，求和会重复计算。
          existing.likeCount = Math.max(existing.likeCount, comment.likeCount ?? 0);
        }
      }
    }
    const comments: CommentItem[] = [];
    contentMap.forEach(({ item, count, likeCount, provider }) => {
      let content = count > 1 ? `${item.content} × ${count}` : item.content;
      if (this.globalParams.global.content.showLikeCount && likeCount >= MIN_LIKE_COUNT_TO_SHOW) {
        content = `${content} ${formatLikeCount(likeCount)}`;
      }
      const color = this.globalParams.global.content.preserveDanmakuColor ? item.color : DEFAULT_COLOR_INT;
      comments.push({
        cid: item.id,
        p: `${item.timestamp.toFixed(2)},${item.mode},${color},[${provider}]` as CommentItem["p"],
        m: content,
      });
    });

    return comments;
  }

  getDanmuWithSegmentTimeByVideoId(id: string, segmentTime?: number) {
    const items = id.split(",").map((item) => {
      const [provider, idString] = item.split(":");
      return {
        provider,
        idString,
      };
    });
    return this.getSegmentWithTime(segmentTime, ...items);
  }

  async getEpisodes(...args: GetEpisodeParam[]) {
    const tasks: Promise<ProviderEpisodeInfo[]>[] = [];
    for (const { provider, idString, episodeNumber, episodeName, airDate, listAll } of uniqWith(args, isEqual)) {
      const scraper = this.scraperMap[provider];
      if (!scraper) continue;
      tasks.push(
        scraper.getEpisodes(idString, episodeNumber, { episodeName, airDate, listAll }).catch((error) => {
          console.error(error);
          return [];
        }),
      );
    }
    const rawResults = await Promise.all(tasks).catch((error) => {
      console.error(error);
      return [];
    });
    const results = rawResults.flat();
    return results.map((item) => {
      return {
        ...item,
        episodeId: `${item.provider}:${item.episodeId}`,
      };
    });
  }

  private getEpisodeNumber(mediaType: MediaType, episode?: string) {
    if (mediaType === MediaType.TV && episode) {
      return parseInt(episode, 10);
    }
    return undefined;
  }

  async getDetailWithAnimeId(
    animeId: string,
    mediaType: MediaType,
    episode?: string,
    context: EpisodeMatchContext = {},
  ) {
    const [provider, idString] = animeId.split(":");
    return await this.getEpisodes({
      provider,
      idString,
      episodeNumber: this.getEpisodeNumber(mediaType, episode),
      ...context,
    });
  }

  async getEpisodeParams(searchParams: SearchDanmuParams) {
    const dramaTasks: Promise<ProviderDramaInfo[]>[] = [];
    for (const scraper of this.scrapers) {
      if (scraper.search) {
        dramaTasks.push(
          scraper.search({ ...searchParams }).catch((error) => {
            console.error(error);
            return [];
          }),
        );
      }
    }
    const results = await Promise.all(dramaTasks);
    const dramas = results.flat();

    const episodeNumber = this.getEpisodeNumber(searchParams.type as MediaType, searchParams.episode);
    const options: GetEpisodeParam[] = [];
    for (const drama of dramas) {
      try {
        const scraper = this.scraperMap[drama.provider];
        if (!scraper) continue;
        const idString = scraper.generateIdString({ dramaId: drama.dramaId });
        options.push({
          provider: drama.provider,
          idString,
          episodeNumber,
          episodeName: searchParams.episodeName as string | undefined,
          airDate: searchParams.airDate as string | undefined,
        });
      } catch (_error) {}
    }

    try {
      if (searchParams.qihooSearch === "true") {
        const qihooMatcher = new QihooMatcher();
        const searchOptions = await qihooMatcher.getEpisodeParams(searchParams);
        options.push(...searchOptions);
      }
    } catch (_error) {}

    return options;
  }

  setGlobalParams(params: BaranwangDanmuUniversal.GlobalParams) {
    const { success, data } = globalParamsConfigSchema.safeParse(params);
    if (success) {
      this.globalParams = data;
      this.scrapers.forEach((scraper) => {
        scraper.providerConfig = data.provider;
      });
    }
    return data;
  }
}

export const scraper = new Scraper();
