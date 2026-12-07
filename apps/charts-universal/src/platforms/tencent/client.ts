import type { ChartMediaType, RawChartItem } from "../../core/types";
import { Fetch } from "../../libs/fetch";
import { Logger } from "../../libs/logger";
import { storage, TTL_2_HOURS, TTL_5_MINUTES } from "../../libs/storage";
import {
  type TencentCardItemParams,
  type TencentFlipInfo,
  type TencentHotSearchItem,
  type TencentMultiTabItem,
  type TencentShelfMeta,
  tencentGetCardResponseSchema,
  tencentGetPageResponseSchema,
  tencentHotSearchResponseSchema,
} from "./schema";

const GET_PAGE_URL =
  "https://pbaccess.video.qq.com/trpc.vector_layout.page_view.PageService/getPage?video_appid=3000010&vversion_platform=2";
const GET_CARD_URL =
  "https://pbaccess.video.qq.com/trpc.vector_layout.page_view.PageService/getCard?video_appid=3000010&vversion_platform=2";
const HOT_SEARCH_URL =
  "https://pbaccess.video.qq.com/trpc.tencentvideohotlistdata.hotlistdata.DoSearchHotListHttp/getSearchHotListHttp";

const DEFAULT_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Origin: "https://v.qq.com",
  Referer: "https://v.qq.com/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
};

const TV_CHANNEL_PAGE_ID = "100113";
const HOT_RANK_PAGE_SIZE = 12;
const HOT_SEARCH_PAGE_SIZE = 20;
const COMING_SOON_PAGE_SIZE = 36;

export type TencentChannelKey = "all" | "tv" | "movie" | "variety" | "cartoon" | "doco" | "child";

export interface TencentChannelConfig {
  key: TencentChannelKey;
  title: string;
  pageId?: string;
  refererPath: string;
  mediaType?: ChartMediaType;
  allowMovieFallback?: boolean;
}

export const TENCENT_CHANNELS: readonly TencentChannelConfig[] = [
  { key: "all", title: "全站", refererPath: "/ranks/pages/index.html?t=hotsearch" },
  { key: "tv", title: "电视剧", pageId: "100113", refererPath: "/channel/tv", mediaType: "tv" },
  { key: "movie", title: "电影", pageId: "100173", refererPath: "/channel/movie", mediaType: "movie" },
  { key: "variety", title: "综艺", pageId: "100109", refererPath: "/channel/variety", mediaType: "tv" },
  { key: "cartoon", title: "动漫", pageId: "100119", refererPath: "/channel/cartoon", mediaType: "tv" },
  {
    key: "doco",
    title: "纪录片",
    pageId: "100105",
    refererPath: "/channel/doco",
    mediaType: "tv",
    allowMovieFallback: true,
  },
  { key: "child", title: "少儿", pageId: "100150", refererPath: "/channel/child", mediaType: "tv" },
] as const;

const DEFAULT_TENCENT_CHANNEL: TencentChannelConfig = TENCENT_CHANNELS[1];
const CHANNEL_MAP = new Map<string, TencentChannelConfig>(TENCENT_CHANNELS.map((item) => [item.key, item]));

export function getTencentChannel(channel?: string): TencentChannelConfig {
  const key = String(channel ?? "").trim();
  return CHANNEL_MAP.get(key) ?? DEFAULT_TENCENT_CHANNEL;
}

export const TENCENT_CHARTS_BY_CHANNEL: Record<TencentChannelKey, readonly WidgetModuleParamOption[]> = {
  all: [{ title: "热搜总榜", value: "hotsearch:0" }],
  tv: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "飙升榜", value: "hot_rank:Soar" },
    { title: "热搜榜", value: "hot_rank:HotSearch" },
    { title: "N 刷榜", value: "hot_rank:WatchNtimes" },
    { title: "女频榜", value: "hot_rank:FemaleLike" },
    { title: "男频榜", value: "hot_rank:MaleLike" },
    { title: "即将上线", value: "tab:coming_soon" },
  ],
  movie: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "热搜榜", value: "hotsearch:1" },
    { title: "最新", value: "tab:new_film" },
    { title: "高分", value: "tab:high_score" },
    { title: "免费", value: "tab:free_film" },
    { title: "即将上线", value: "tab:coming_soon" },
  ],
  variety: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "飙升榜", value: "hot_rank:Soar" },
    { title: "热搜榜", value: "hot_rank:HotSearch" },
    { title: "游戏综艺榜", value: "hot_rank:Game" },
    { title: "情感综艺榜", value: "hot_rank:Emotion" },
    { title: "音乐舞台榜", value: "hot_rank:Music" },
    { title: "喜剧综艺榜", value: "hot_rank:Comedy" },
    { title: "脱口秀综艺榜", value: "hot_rank:Talkshow" },
    { title: "即将上线", value: "tab:coming_soon" },
  ],
  cartoon: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "热搜榜", value: "hotsearch:3" },
    { title: "即将上线", value: "tab:coming_soon" },
  ],
  doco: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "热搜榜", value: "hotsearch:9" },
    { title: "近期上新", value: "tab:recent" },
    { title: "豆瓣高分", value: "rec:豆瓣高分" },
    { title: "腾讯出品", value: "rec:腾讯出品" },
    { title: "央视", value: "rec:央视" },
    { title: "BBC", value: "rec:BBC" },
    { title: "国家地理", value: "rec:国家地理" },
  ],
  child: [
    { title: "热播榜", value: "hot_rank:HotPlay" },
    { title: "热搜榜", value: "hotsearch:106" },
  ],
};

export function resolveTencentChart(channelKey: TencentChannelKey, chart?: string): WidgetModuleParamOption {
  const options = TENCENT_CHARTS_BY_CHANNEL[channelKey];
  const trimmed = String(chart ?? "").trim();
  return options.find((opt) => opt.value === trimmed) ?? options[0];
}

function inferMediaTypeFromVideoType(videoType?: string): {
  mediaType?: ChartMediaType;
  allowMovieFallback?: boolean;
} {
  switch (videoType) {
    case "1":
      return { mediaType: "movie" };
    case "2":
    case "3":
    case "10":
    case "106":
      return { mediaType: "tv" };
    case "9":
      return { mediaType: "tv", allowMovieFallback: true };
    default:
      return {};
  }
}

function cleanImageUrl(url?: string): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  return trimmed;
}

function cardToRawItem(params: TencentCardItemParams, channel: TencentChannelConfig): RawChartItem | null {
  const nativeId = (params.cid || params.item_id || "").trim();
  const title = (params.mz_title || params.title || params.priority_title || "").trim();
  if (!nativeId || !title) return null;

  const inferred = inferMediaTypeFromVideoType(params.type || params.media_firstid);
  const mediaType = channel.mediaType ?? inferred.mediaType;
  const allowMovieFallback = channel.allowMovieFallback ?? inferred.allowMovieFallback;

  const rankNum = params.rank_num ? Number(params.rank_num) : NaN;
  const subtitle = (params.mz_sub_title || params.sub_title || params.rec_subtitle || "").trim() || undefined;
  const description = (params.rec_normal_reason || params.rec_subtitle || "").trim() || undefined;
  const genreTitle =
    params.main_genre?.trim() ||
    (params.topic_label
      ? params.topic_label
          .split("|")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 3)
          .join(" / ")
      : undefined);

  return {
    platform: "tencent",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(mediaType ? { mediaType } : {}),
    ...(allowMovieFallback ? { allowMovieFallback } : {}),
    ...(Number.isSafeInteger(rankNum) && rankNum > 0 ? { rank: rankNum } : {}),
    ...(cleanImageUrl(params.image_url_vertical) ? { posterUrl: cleanImageUrl(params.image_url_vertical) } : {}),
    ...(cleanImageUrl(params.ready_image_url || params.image_url)
      ? { backdropUrl: cleanImageUrl(params.ready_image_url || params.image_url) }
      : {}),
    ...(params.publish_date?.trim() ? { releaseDate: params.publish_date.trim() } : {}),
    ...(genreTitle ? { genreTitle } : {}),
  };
}

function hotSearchToRawItem(
  item: TencentHotSearchItem,
  rank: number,
  channel: TencentChannelConfig,
): RawChartItem | null {
  const nativeId = item.ID.trim();
  const title = item.Query.trim();
  if (!nativeId || !title) return null;

  const inferred = inferMediaTypeFromVideoType(item.VideoType);
  const mediaType = channel.mediaType ?? inferred.mediaType;
  const allowMovieFallback = channel.allowMovieFallback ?? inferred.allowMovieFallback;
  const subtitle = item.SecondTitle.trim() || undefined;
  const backdropUrl = cleanImageUrl(item.HzImgURL);

  return {
    platform: "tencent",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(mediaType ? { mediaType } : {}),
    ...(allowMovieFallback ? { allowMovieFallback } : {}),
    rank,
    ...(backdropUrl ? { backdropUrl } : {}),
  };
}

function cloneFlipInfo(flipInfo: TencentFlipInfo): TencentFlipInfo {
  return {
    ...flipInfo,
    module_strategy_id: { ...flipInfo.module_strategy_id },
    flip_params: { ...flipInfo.flip_params },
    relace_children_key: [...flipInfo.relace_children_key],
  };
}

export class TencentChartClient {
  private readonly logger = new Logger("腾讯视频");

  private readonly fetch = new Fetch({ headers: DEFAULT_HEADERS });

  async getShelfMeta(pageId: string): Promise<TencentShelfMeta> {
    const cacheKey = `charts:tencent:shelf:${pageId}`;
    const cached = await storage.getJson<TencentShelfMeta>(cacheKey);
    if (cached) return cached;

    const response = await this.fetch.post(
      GET_PAGE_URL,
      {
        page_params: {
          page_type: "channel",
          page_id: pageId,
          scene: "channel",
          new_mark_label_enabled: "1",
        },
        page_bypass_params: {
          params: {
            platform_id: "2",
            caller_id: "3000010",
            data_mode: "default",
            user_mode: "default",
            specified_strategy: "",
            page_type: "channel",
            page_id: pageId,
            scene: "channel",
            new_mark_label_enabled: "1",
          },
          scene: "channel",
          app_version: "",
          abtest_bypass_id: "",
        },
        page_context: null,
      },
      {
        headers: { "Content-Type": "application/json" },
        schema: tencentGetPageResponseSchema,
        successStatus: [200],
      },
    );

    if (!response.data) {
      throw new Error(`未获取到腾讯视频频道 ${pageId} 的榜单配置`);
    }

    storage.setJson(cacheKey, response.data, { ttl: TTL_2_HOURS });
    return response.data;
  }

  async fetchHotSearch(channelId: string, page: number, channel: TencentChannelConfig): Promise<RawChartItem[]> {
    const pageNum = page - 1;
    const response = await this.fetch.get(HOT_SEARCH_URL, {
      params: {
        ChannelID: channelId,
        PageSize: HOT_SEARCH_PAGE_SIZE,
        PageNum: pageNum,
        SceneID: 2,
      },
      headers: { Referer: `https://v.qq.com${channel.refererPath}` },
      schema: tencentHotSearchResponseSchema,
      successStatus: [200],
      cache: {
        cacheKey: `charts:tencent:hotsearch:${channelId}:${page}`,
        ttl: TTL_5_MINUTES,
      },
    });

    const items = response.data ?? [];
    const results: RawChartItem[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const mapped = hotSearchToRawItem(items[i], pageNum * HOT_SEARCH_PAGE_SIZE + i + 1, channel);
      if (mapped) results.push(mapped);
    }
    return results;
  }

  async fetchHotRank(
    channel: TencentChannelConfig,
    rankName: string,
    tabTitle: string,
    page: number,
  ): Promise<RawChartItem[]> {
    const channelPageId = channel.pageId;
    if (!channelPageId) {
      throw new Error(`频道 ${channel.title} 不支持 hot_rank 榜单`);
    }

    // 先读本频道的 shelf；如果本频道页面未直接配置 hot_rank tab（如电影/动漫/少儿的 HotPlay），
    // 复用电视剧频道（100113）的 hot_rank 策略模板并替换 rank_channel_id / source_key。
    let shelf = await this.getShelfMeta(channelPageId);
    let templateTab =
      shelf.tabs.find((t) => t.tab_type === "hot_rank" && t.rank_name === rankName) ??
      shelf.tabs.find((t) => t.tab_type === "hot_rank");

    if (!templateTab && channelPageId !== TV_CHANNEL_PAGE_ID) {
      shelf = await this.getShelfMeta(TV_CHANNEL_PAGE_ID);
      templateTab = shelf.tabs.find((t) => t.tab_type === "hot_rank");
    }

    if (!templateTab) {
      throw new Error(`未找到腾讯视频 ${channel.title} 的榜单模板`);
    }

    const pageNum = page - 1;
    const flipInfo = cloneFlipInfo(shelf.flipInfo);
    flipInfo.flip_params.source_key = channelPageId;
    flipInfo.flip_params.page_num = String(pageNum);
    if (pageNum > 0) {
      flipInfo.sub_module_id = "";
      flipInfo.flip_params.flip_context = `page_num=${pageNum}&offset=${pageNum * HOT_RANK_PAGE_SIZE}`;
    }

    const pageParams: Record<string, string> = {
      rank_channel_id: channelPageId,
      rank_name: rankName,
      rank_page_size: String(HOT_RANK_PAGE_SIZE),
      ...(templateTab.tab_mvl_sub_mod_id ? { tab_mvl_sub_mod_id: templateTab.tab_mvl_sub_mod_id } : {}),
      tab_name: tabTitle,
      tab_type: "hot_rank",
      ...(templateTab.tab_vl_data_src ? { tab_vl_data_src: templateTab.tab_vl_data_src } : {}),
      page_id: "scms_shake",
      page_type: "scms_shake",
      source_key: "",
      tag_id: "",
      tag_type: "",
      new_mark_label_enabled: "1",
    };

    const response = await this.fetch.post(
      GET_CARD_URL,
      {
        page_params: pageParams,
        page_context: pageNum === 0 ? { page_index: "1" } : {},
        flip_info: flipInfo,
      },
      {
        headers: {
          "Content-Type": "application/json",
          Referer: `https://v.qq.com${channel.refererPath}`,
        },
        schema: tencentGetCardResponseSchema,
        successStatus: [200],
        cache: {
          cacheKey: `charts:tencent:hot_rank:${channelPageId}:${rankName}:${page}`,
          ttl: TTL_5_MINUTES,
        },
      },
    );

    const cards = response.data?.items ?? [];
    if (!cards.length) return [];

    // 防止服务端翻页越界回绕到第 1 名时出现重复页。
    if (page > 1 && cards[0]?.rank_num === "1") {
      return [];
    }

    return cards.map((card) => cardToRawItem(card, channel)).filter((item): item is RawChartItem => item !== null);
  }

  async fetchShelfTab(
    channel: TencentChannelConfig,
    matcher: (tab: TencentMultiTabItem) => boolean,
    cacheTag: string,
    page: number,
  ): Promise<RawChartItem[]> {
    const channelPageId = channel.pageId;
    if (!channelPageId) return [];

    const shelf = await this.getShelfMeta(channelPageId);
    const tab = shelf.tabs.find(matcher);
    if (!tab) {
      this.logger.warn(`频道 ${channel.title} 未找到目标 Tab`, cacheTag);
      return [];
    }

    const isComingSoon = tab.tab_type === "coming_soon";
    // 除 coming_soon 外的推荐型 Tab（最新/高分/免费/豆瓣高分等）为单页货架，第 2 页起返回空数组避免重复。
    if (!isComingSoon && page > 1) {
      return [];
    }

    const pageNum = page - 1;
    const flipInfo = cloneFlipInfo(shelf.flipInfo);
    flipInfo.flip_params.page_num = String(pageNum);
    if (isComingSoon && pageNum > 0) {
      flipInfo.sub_module_id = "";
      flipInfo.flip_params.flip_context = `offset=${pageNum * COMING_SOON_PAGE_SIZE}`;
    }

    const pageParams: Record<string, string> = {
      ...Object.fromEntries(
        Object.entries(tab).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
      ),
      page_id: "scms_shake",
      page_type: "scms_shake",
      source_key: "",
      tag_id: "",
      tag_type: "",
      new_mark_label_enabled: "1",
    };

    const response = await this.fetch.post(
      GET_CARD_URL,
      {
        page_params: pageParams,
        page_context: pageNum === 0 ? { page_index: "1" } : {},
        flip_info: flipInfo,
      },
      {
        headers: {
          "Content-Type": "application/json",
          Referer: `https://v.qq.com${channel.refererPath}`,
        },
        schema: tencentGetCardResponseSchema,
        successStatus: [200],
        cache: {
          cacheKey: `charts:tencent:tab:${channelPageId}:${cacheTag}:${page}`,
          ttl: TTL_5_MINUTES,
        },
      },
    );

    const cards = response.data?.items ?? [];
    return cards.map((card) => cardToRawItem(card, channel)).filter((item): item is RawChartItem => item !== null);
  }

  async fetchChart(channelKey: TencentChannelKey, chartValue: string, page: number): Promise<RawChartItem[]> {
    const channel = getTencentChannel(channelKey);
    const chartOption = resolveTencentChart(channel.key, chartValue);
    const [kind, ...rest] = chartOption.value.split(":");
    const target = rest.join(":");

    switch (kind) {
      case "hotsearch":
        return this.fetchHotSearch(target, page, channel);
      case "hot_rank":
        return this.fetchHotRank(channel, target, chartOption.title, page);
      case "tab":
        return this.fetchShelfTab(channel, (tab) => tab.tab_type === target, `tab:${target}`, page);
      case "rec":
        return this.fetchShelfTab(
          channel,
          (tab) => tab.tab_type === "rec" && tab.tab_name === target,
          `rec:${target}`,
          page,
        );
      default:
        throw new Error(`不支持的腾讯视频榜单类型: ${chartOption.value}`);
    }
  }
}
