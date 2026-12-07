import type { ChartMediaType, RawChartItem } from "../../core/types";
import { Fetch } from "../../libs/fetch";
import { TTL_5_MINUTES } from "../../libs/storage";
import { type IqiyiRankItem, iqiyiRankListResponseSchema } from "./schema";

const RANK_LIST_URL = "https://mesh.if.iqiyi.com/portal/pcw/rankList/comSecRankList";
const IQIYI_PAGE_SIZE = 25;
const IQIYI_APP_VERSION = "17.121.27187";

const DEFAULT_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Origin: "https://www.iqiyi.com",
  Referer: "https://www.iqiyi.com/ranks1/2/0",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
};

export type IqiyiChannelKey = "all" | "tv" | "movie" | "variety" | "cartoon" | "doco" | "child";

export interface IqiyiChannelConfig {
  key: IqiyiChannelKey;
  title: string;
  channelId: string;
  mediaType?: ChartMediaType;
  allowMovieFallback?: boolean;
}

export const IQIYI_CHANNELS: readonly IqiyiChannelConfig[] = [
  { key: "all", title: "全站", channelId: "-1" },
  { key: "tv", title: "电视剧", channelId: "2", mediaType: "tv" },
  { key: "movie", title: "电影", channelId: "1", mediaType: "movie" },
  { key: "variety", title: "综艺", channelId: "6", mediaType: "tv" },
  { key: "cartoon", title: "动漫", channelId: "4", mediaType: "tv" },
  { key: "doco", title: "纪录片", channelId: "3", mediaType: "tv", allowMovieFallback: true },
  { key: "child", title: "少儿", channelId: "15", mediaType: "tv" },
] as const;

const DEFAULT_IQIYI_CHANNEL: IqiyiChannelConfig = IQIYI_CHANNELS[1];
const CHANNEL_MAP = new Map<string, IqiyiChannelConfig>(IQIYI_CHANNELS.map((item) => [item.key, item]));

export function getIqiyiChannel(channel?: string): IqiyiChannelConfig {
  const key = String(channel ?? "").trim();
  return CHANNEL_MAP.get(key) ?? DEFAULT_IQIYI_CHANNEL;
}

export const IQIYI_CHARTS_BY_CHANNEL: Record<IqiyiChannelKey, readonly WidgetModuleParamOption[]> = {
  all: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "热搜榜", value: "-10" },
    { title: "必看榜", value: "-6" },
    { title: "免费榜", value: "-18" },
    { title: "期待榜", value: "-8" },
    { title: "N 刷榜", value: "-21" },
  ],
  tv: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "必看榜", value: "-6" },
    { title: "高分榜", value: "-4" },
    { title: "免费榜", value: "-18" },
    { title: "期待榜", value: "-8" },
    { title: "N 刷榜", value: "-21" },
    { title: "都市榜", value: "8014138172289033" },
    { title: "悬疑罪案榜", value: "5836257895783433" },
    { title: "古偶榜", value: "4560012032092733" },
    { title: "年代榜", value: "4087536347797533" },
    { title: "仙侠榜", value: "2702998094667233" },
    { title: "谍战榜", value: "3986463450987233" },
    { title: "家庭榜", value: "2375714428805633" },
    { title: "警匪榜", value: "7245663290192433" },
    { title: "喜剧榜", value: "3842875764248933" },
    { title: "励志榜", value: "2971723653646733" },
  ],
  movie: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "热搜榜", value: "-10" },
    { title: "必看榜", value: "-6" },
    { title: "高分榜", value: "-4" },
    { title: "免费榜", value: "-18" },
    { title: "票房榜", value: "-22" },
    { title: "网络票房榜", value: "-23" },
    { title: "云影院票房榜", value: "-16" },
    { title: "N 刷榜", value: "-21" },
    { title: "动作榜", value: "7086834452347833" },
    { title: "科幻榜", value: "2771984357569433" },
    { title: "悬疑罪案榜", value: "5836257895783433" },
    { title: "喜剧榜", value: "3842875764248933" },
    { title: "奇幻榜", value: "8035796650176933" },
    { title: "枪战榜", value: "8201844980650933" },
    { title: "战争榜", value: "4705204050526533" },
    { title: "家庭榜", value: "2375714428805633" },
    { title: "青春榜", value: "8902937931540733" },
    { title: "恐怖榜", value: "7128547076428333" },
  ],
  variety: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "必看榜", value: "-6" },
    { title: "高分榜", value: "-4" },
    { title: "真人秀榜", value: "7220796148913633" },
    { title: "搞笑榜", value: "4749323172149933" },
    { title: "音乐榜", value: "1733179584798033" },
    { title: "情感榜", value: "5844279554260833" },
    { title: "游戏榜", value: "2709415421448933" },
    { title: "旅行榜", value: "4529529729880233" },
    { title: "美食榜", value: "1295197031954033" },
    { title: "文化榜", value: "1026471472974333" },
    { title: "访谈榜", value: "7119723252103433" },
    { title: "益智榜", value: "8540358968380133" },
  ],
  cartoon: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "热搜榜", value: "-10" },
    { title: "国漫榜", value: "8052642132978633" },
    { title: "日漫榜", value: "6234934322090433" },
    { title: "必看榜", value: "-6" },
    { title: "高分榜", value: "-4" },
    { title: "免费榜", value: "-18" },
    { title: "期待榜", value: "-8" },
    { title: "热血榜", value: "1521407801005233" },
    { title: "奇幻榜", value: "8035796650176933" },
    { title: "动作榜", value: "7086834452347833" },
    { title: "推理榜", value: "7174270529747233" },
    { title: "恋爱榜", value: "1843878471780633" },
    { title: "冒险榜", value: "5354958387163433" },
    { title: "搞笑榜", value: "1708312443519433" },
    { title: "校园榜", value: "4022560914133933" },
    { title: "日常榜", value: "7226411309847633" },
    { title: "泡面榜", value: "5139977939979833" },
  ],
  doco: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "高分榜", value: "-4" },
    { title: "人文榜", value: "7692469667361233" },
    { title: "自然榜", value: "3254086032037333" },
    { title: "探秘榜", value: "5384638523528433" },
    { title: "历史榜", value: "5641331594792433" },
    { title: "军事榜", value: "8868444800089633" },
    { title: "美食榜", value: "5083826330640833" },
    { title: "社会榜", value: "4868043717609733" },
  ],
  child: [
    { title: "热播榜", value: "0" },
    { title: "飙升榜", value: "-1" },
    { title: "高分榜", value: "-4" },
    { title: "动画片榜", value: "7418128947447833" },
    { title: "少儿电影榜", value: "4633009124233433" },
    { title: "益智榜", value: "3822019452208733" },
    { title: "儿歌榜", value: "2475985159768133" },
    { title: "百科榜", value: "3087235535715533" },
  ],
};

export function resolveIqiyiChart(channelKey: IqiyiChannelKey, chart?: string): WidgetModuleParamOption {
  const options = IQIYI_CHARTS_BY_CHANNEL[channelKey];
  const trimmed = String(chart ?? "").trim();
  return options.find((opt) => opt.value === trimmed) ?? options[0];
}

function inferMediaTypeFromChannelId(channelId?: number): {
  mediaType?: ChartMediaType;
  allowMovieFallback?: boolean;
} {
  switch (channelId) {
    case 1:
      return { mediaType: "movie" };
    case 2:
    case 4:
    case 6:
    case 15:
    case 35:
    case 37:
    case 10010:
      return { mediaType: "tv" };
    case 3:
      return { mediaType: "tv", allowMovieFallback: true };
    default:
      return {};
  }
}

function normalizeImageUrl(url?: string): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://")) return `https://${trimmed.slice("http://".length)}`;
  return trimmed;
}

/** 解析爱奇艺 tags 字段（形如 "2026 / 悬疑 罪案 / 林柏叡 晏紫东"）。 */
export function parseIqiyiTags(tags?: string): { releaseDate?: string; genreTitle?: string } {
  const parts = String(tags ?? "")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return {};

  let releaseDate: string | undefined;
  let genreIndex = 0;
  if (/^\d{4}$/.test(parts[0])) {
    releaseDate = parts[0];
    genreIndex = 1;
  }

  const rawGenre = parts[genreIndex];
  const genreTitle = rawGenre
    ? rawGenre
        .split(/\s+/)
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(" / ")
    : undefined;

  return {
    ...(releaseDate ? { releaseDate } : {}),
    ...(genreTitle ? { genreTitle } : {}),
  };
}

function rankItemToRawItem(item: IqiyiRankItem, rank: number, channel: IqiyiChannelConfig): RawChartItem | null {
  const nativeId = (item.aid || item.id || item.tvid).trim();
  const title = item.title.trim();
  if (!nativeId || !title) return null;

  const inferred = inferMediaTypeFromChannelId(item.channelId);
  const mediaType = channel.mediaType ?? inferred.mediaType;
  const allowMovieFallback = channel.allowMovieFallback ?? inferred.allowMovieFallback;
  const { releaseDate, genreTitle } = parseIqiyiTags(item.tags);

  const subtitle = (item.promptDesc || item.badgeIndex || item.recIndex).trim() || undefined;
  const description = item.desc.trim() || undefined;
  const posterUrl = normalizeImageUrl(item.img);
  const backdropUrl = normalizeImageUrl(item.imageCover);

  return {
    platform: "iqiyi",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(mediaType ? { mediaType } : {}),
    ...(allowMovieFallback ? { allowMovieFallback } : {}),
    rank,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(releaseDate ? { releaseDate } : {}),
    ...(genreTitle ? { genreTitle } : {}),
  };
}

export class IqiyiChartClient {
  private readonly fetch = new Fetch({ headers: DEFAULT_HEADERS });

  async fetchChart(channelKey: IqiyiChannelKey, chartValue: string, page: number): Promise<RawChartItem[]> {
    const channel = getIqiyiChannel(channelKey);
    const chartOption = resolveIqiyiChart(channel.key, chartValue);
    const tag = chartOption.value;

    const response = await this.fetch.get(RANK_LIST_URL, {
      params: {
        v: IQIYI_APP_VERSION,
        refresh: "0",
        server: "false",
        page_st: tag,
        tag,
        category_id: channel.channelId,
        channelId: channel.channelId,
        date: "",
        pg_num: String(page),
        version: IQIYI_APP_VERSION,
      },
      headers: {
        Referer: `https://www.iqiyi.com/ranks1/${channel.channelId}/${tag}`,
      },
      schema: iqiyiRankListResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:iqiyi:rank:${channel.channelId}:${tag}:${page}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const items = response.data ?? [];
    const results: RawChartItem[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const rank = (page - 1) * IQIYI_PAGE_SIZE + i + 1;
      const mapped = rankItemToRawItem(items[i], rank, channel);
      if (mapped) results.push(mapped);
    }
    return results;
  }
}
