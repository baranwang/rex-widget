import type { ChartMediaType, RawChartItem } from "../../core/types";
import { Fetch } from "../../libs/fetch";
import { TTL_5_MINUTES } from "../../libs/storage";
import {
  type MgtvDynamicItem,
  type MgtvPiankuDoc,
  mgtvDynamicChannelResponseSchema,
  mgtvPiankuResponseSchema,
} from "./schema";

const PIANKU_LIST_URL = "https://pianku.api.mgtv.com/rider/list/pcweb/v3";
const DYNAMIC_CHANNEL_BASE =
  "https://dc.bz.mgtv.com/dynamic/v1/channel/index/e9255ee8-25e8-4908-8db7-d308581b4c34/9.1.4/10_15/10000000/space/0/4";
const MGTV_PAGE_SIZE = 20;

const DEFAULT_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Origin: "https://www.mgtv.com",
  Referer: "https://www.mgtv.com/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
};

export type MgtvChannelKey = "tv" | "variety" | "movie" | "cartoon" | "doco" | "child";

export interface MgtvChannelConfig {
  key: MgtvChannelKey;
  title: string;
  channelId: string;
  mediaType: ChartMediaType;
  allowMovieFallback?: boolean;
}

export const MGTV_CHANNELS: readonly MgtvChannelConfig[] = [
  { key: "tv", title: "电视剧", channelId: "2", mediaType: "tv" },
  { key: "variety", title: "综艺", channelId: "1", mediaType: "tv" },
  { key: "movie", title: "电影", channelId: "3", mediaType: "movie" },
  { key: "cartoon", title: "动漫", channelId: "50", mediaType: "tv" },
  { key: "doco", title: "纪录片", channelId: "51", mediaType: "tv", allowMovieFallback: true },
  { key: "child", title: "少儿", channelId: "10", mediaType: "tv" },
] as const;

const DEFAULT_MGTV_CHANNEL: MgtvChannelConfig = MGTV_CHANNELS[0];
const CHANNEL_MAP = new Map<string, MgtvChannelConfig>(MGTV_CHANNELS.map((item) => [item.key, item]));

export function getMgtvChannel(channel?: string): MgtvChannelConfig {
  const key = String(channel ?? "").trim();
  return CHANNEL_MAP.get(key) ?? DEFAULT_MGTV_CHANNEL;
}

/**
 * 榜单 value 约定：
 * - `pianku:<sort>:<kind>:<chargeInfo>:<edition>`：芒果片库分页接口
 * - `dc:<dynamicId>:<moduleTitle>`：芒果频道精选模块（如 4/热播剧集、6/王牌节目）
 */
export const MGTV_CHARTS_BY_CHANNEL: Record<MgtvChannelKey, readonly WidgetModuleParamOption[]> = {
  tv: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "正在热播", value: "dc:4:热播剧集" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "免费榜", value: "pianku:c2:a1:b1:a1" },
    { title: "爱情榜", value: "pianku:c2:3094:a1:a1" },
    { title: "都市榜", value: "pianku:c2:3093:a1:a1" },
    { title: "古装榜", value: "pianku:c2:148:a1:a1" },
    { title: "悬疑榜", value: "pianku:c2:3002:a1:a1" },
    { title: "青春榜", value: "pianku:c2:3003:a1:a1" },
    { title: "奇幻榜", value: "pianku:c2:3092:a1:a1" },
    { title: "家庭榜", value: "pianku:c2:3007:a1:a1" },
    { title: "武侠榜", value: "pianku:c2:3090:a1:a1" },
  ],
  variety: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "王牌节目", value: "dc:6:王牌节目" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "免费榜", value: "pianku:c2:a1:b1:a1" },
    { title: "推理榜", value: "pianku:c2:3075:a1:a1" },
    { title: "音乐榜", value: "pianku:c2:8:a1:a1" },
    { title: "生活榜", value: "pianku:c2:9:a1:a1" },
    { title: "情感榜", value: "pianku:c2:7:a1:a1" },
    { title: "旅游榜", value: "pianku:c2:170:a1:a1" },
    { title: "文化榜", value: "pianku:c2:3143:a1:a1" },
  ],
  movie: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "院线大片", value: "pianku:c2:a1:a1:182" },
    { title: "独播影院", value: "pianku:c2:a1:a1:183" },
    { title: "免费榜", value: "pianku:c2:a1:b1:a1" },
    { title: "爱情榜", value: "pianku:c2:175:a1:a1" },
    { title: "喜剧榜", value: "pianku:c2:176:a1:a1" },
    { title: "剧情榜", value: "pianku:c2:3028:a1:a1" },
    { title: "科幻榜", value: "pianku:c2:178:a1:a1" },
    { title: "奇幻榜", value: "pianku:c2:3027:a1:a1" },
    { title: "青春榜", value: "pianku:c2:39:a1:a1" },
  ],
  cartoon: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "TV 版", value: "pianku:c2:a1:a1:57" },
    { title: "剧场版", value: "pianku:c2:a1:a1:165" },
    { title: "恋爱榜", value: "pianku:c2:84:a1:a1" },
    { title: "冒险榜", value: "pianku:c2:87:a1:a1" },
    { title: "玄幻榜", value: "pianku:c2:3150:a1:a1" },
    { title: "搞笑榜", value: "pianku:c2:62:a1:a1" },
    { title: "魔法榜", value: "pianku:c2:64:a1:a1" },
    { title: "武侠榜", value: "pianku:c2:195:a1:a1" },
  ],
  doco: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "文化榜", value: "pianku:c2:98:a1:a1" },
    { title: "历史榜", value: "pianku:c2:100:a1:a1" },
    { title: "生活榜", value: "pianku:c2:97:a1:a1" },
    { title: "励志榜", value: "pianku:c2:99:a1:a1" },
    { title: "乡村榜", value: "pianku:c2:3147:a1:a1" },
    { title: "职业榜", value: "pianku:c2:3148:a1:a1" },
  ],
  child: [
    { title: "热播榜", value: "pianku:c2:a1:a1:a1" },
    { title: "最新榜", value: "pianku:c1:a1:a1:a1" },
    { title: "冒险榜", value: "pianku:c2:87:a1:a1" },
    { title: "益智榜", value: "pianku:c2:83:a1:a1" },
    { title: "魔法榜", value: "pianku:c2:3103:a1:a1" },
    { title: "机甲榜", value: "pianku:c2:3104:a1:a1" },
    { title: "儿歌榜", value: "pianku:c2:184:a1:a1" },
    { title: "经典榜", value: "pianku:c2:95:a1:a1" },
  ],
};

export function resolveMgtvChart(channelKey: MgtvChannelKey, chart?: string): WidgetModuleParamOption {
  const options = MGTV_CHARTS_BY_CHANNEL[channelKey];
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

const CLIP_TITLE_NOISE = /(?:花絮|特辑|专访|预告|官宣|杀青|片花|看点|抢先看)/;

function formatMgtvSubtitle(raw?: string): string | undefined {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return undefined;
  if (/[,，]/.test(trimmed)) {
    const names = trimmed
      .split(/[,，]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 3);
    return names.length ? names.join(" · ") : undefined;
  }
  return trimmed;
}

function piankuDocToRawItem(doc: MgtvPiankuDoc, rank: number, channel: MgtvChannelConfig): RawChartItem | null {
  const nativeId = doc.clipId.trim();
  const title = doc.title.trim();
  if (!nativeId || !title) return null;

  const genres = doc.kind
    .map((g) => g.trim())
    .filter((g) => g && g !== "芒果出品")
    .slice(0, 3);
  const genreTitle = genres.length ? genres.join(" / ") : undefined;
  const releaseDate = /^\d{4}$/.test(doc.year.trim()) ? doc.year.trim() : undefined;
  const description = doc.story.trim() || undefined;
  const subtitle = formatMgtvSubtitle(doc.subtitle) || description || genreTitle || undefined;
  const posterUrl = normalizeImageUrl(doc.img || doc.imgV);
  const backdropUrl = normalizeImageUrl(doc.imgUrlH);

  return {
    platform: "mgtv",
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
    ...(genreTitle ? { genreTitle } : {}),
  };
}

function dynamicItemToRawItem(item: MgtvDynamicItem, rank: number, channel: MgtvChannelConfig): RawChartItem | null {
  const nativeId = item.jumpId.trim();
  const title = item.name.trim();
  if (!/^\d+$/.test(nativeId) || !title || CLIP_TITLE_NOISE.test(title)) {
    return null;
  }

  const subtitle = item.subName.trim() || undefined;
  const posterUrl = normalizeImageUrl(item.imageV || item.imageNew);
  const backdropUrl = normalizeImageUrl(item.imageH);

  return {
    platform: "mgtv",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    mediaType: channel.mediaType,
    ...(channel.allowMovieFallback ? { allowMovieFallback: true } : {}),
    rank,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
  };
}

export class MgtvChartClient {
  private readonly fetch = new Fetch({ headers: DEFAULT_HEADERS });

  private async fetchDynamicShelf(
    dynamicId: string,
    moduleTitle: string,
    channel: MgtvChannelConfig,
    page: number,
  ): Promise<RawChartItem[]> {
    // 频道编辑精选模块无分页，第 2 页起返回空避免重复
    if (page > 1) return [];

    const response = await this.fetch.get(`${DYNAMIC_CHANNEL_BASE}/${dynamicId}`, {
      params: {
        osType: "mac",
        seqId: "e9255ee8-25e8-4908-8db7-d308581b4c34",
        device: "pc",
        playList: "",
        cxid: "8kpqp21m4cm",
      },
      schema: mgtvDynamicChannelResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:mgtv:dc:${dynamicId}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const modules = response.data?.data ?? [];
    const target = modules.find((mod) => mod.moduleTitle.trim() === moduleTitle);
    const items = (target?.DSLList ?? []).flatMap((dsl) => dsl.data?.items ?? []);

    const seen = new Set<string>();
    const results: RawChartItem[] = [];
    for (const item of items) {
      const mapped = dynamicItemToRawItem(item, results.length + 1, channel);
      if (!mapped || seen.has(mapped.nativeId)) continue;
      seen.add(mapped.nativeId);
      results.push(mapped);
    }
    return results;
  }

  async fetchChart(channelKey: MgtvChannelKey, chartValue: string, page: number): Promise<RawChartItem[]> {
    const channel = getMgtvChannel(channelKey);
    const chartOption = resolveMgtvChart(channel.key, chartValue);
    const parts = chartOption.value.split(":");

    if (parts[0] === "dc" && parts[1] && parts[2]) {
      return this.fetchDynamicShelf(parts[1], parts.slice(2).join(":"), channel, page);
    }

    const sort = parts[1] || "c2";
    const kind = parts[2] || "a1";
    const chargeInfo = parts[3] || "a1";
    const edition = parts[4] || "a1";

    const response = await this.fetch.get(PIANKU_LIST_URL, {
      params: {
        allowedRC: "1",
        platform: "pcweb",
        channelId: channel.channelId,
        pn: String(page),
        pc: String(MGTV_PAGE_SIZE),
        hudong: "1",
        _support: "10000000",
        kind,
        area: "a1",
        year: "all",
        chargeInfo,
        ...(edition !== "a1" ? { edition } : {}),
        sort,
      },
      schema: mgtvPiankuResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:mgtv:pianku:${channel.channelId}:${sort}:${kind}:${chargeInfo}:${edition}:${page}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const docs = response.data?.data?.hitDocs ?? [];
    const results: RawChartItem[] = [];
    for (let i = 0; i < docs.length; i += 1) {
      const rank = (page - 1) * MGTV_PAGE_SIZE + i + 1;
      const mapped = piankuDocToRawItem(docs[i], rank, channel);
      if (mapped) results.push(mapped);
    }
    return results;
  }
}
