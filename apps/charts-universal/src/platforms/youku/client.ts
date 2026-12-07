import type { ChartMediaType, RawChartItem } from "../../core/types";
import { Fetch } from "../../libs/fetch";
import { md5Hex } from "../../libs/md5";
import { storage, TTL_5_MINUTES } from "../../libs/storage";
import {
  extractYoukuGridNode,
  type YoukuBillboardItemNode,
  type YoukuBillboardSession,
  type YoukuGatewayResponse,
  youkuGatewayResponseSchema,
} from "./schema";

const MTOP_GATEWAY_URL = "https://acs.youku.com/h5/mtop.youku.columbus.gateway.new.execute/1.0/";
const MTOP_API = "mtop.youku.columbus.gateway.new.execute";
const MTOP_VERSION = "1.0";
const MTOP_APP_KEY = "24679788";
const MTOP_MS_CODE = "2019041100";
const YOUKU_DEFAULT_PAGE_SIZE = 20;
const MTOP_COOKIE_CACHE_KEY = "charts:youku:mtop-cookie:v1";
const MTOP_COOKIE_TTL_SECONDS = 30 * 60;

const DEFAULT_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "zh-CN,zh;q=0.9",
  Origin: "https://www.youku.com",
  Referer: "https://www.youku.com/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
};

const SYSTEM_INFO = JSON.stringify({
  device: "pcweb",
  os: "pcweb",
  ver: "1.0.0.0",
  guid: "1590141704165YXe",
  appPackageKey: "com.youku.pcweb",
  appkey: MTOP_APP_KEY,
});

export type YoukuChannelKey = "all" | "tv" | "movie" | "variety" | "cartoon" | "doco" | "child";

export interface YoukuChannelConfig {
  key: YoukuChannelKey;
  title: string;
  mediaType?: ChartMediaType;
  allowMovieFallback?: boolean;
}

export const YOUKU_CHANNELS: readonly YoukuChannelConfig[] = [
  { key: "all", title: "全站" },
  { key: "tv", title: "电视剧", mediaType: "tv" },
  { key: "movie", title: "电影", mediaType: "movie" },
  { key: "variety", title: "综艺", mediaType: "tv" },
  { key: "cartoon", title: "动漫", mediaType: "tv" },
  { key: "doco", title: "纪录片", mediaType: "tv", allowMovieFallback: true },
  { key: "child", title: "少儿", mediaType: "tv" },
] as const;

const DEFAULT_YOUKU_CHANNEL: YoukuChannelConfig = YOUKU_CHANNELS[1];
const CHANNEL_MAP = new Map<string, YoukuChannelConfig>(YOUKU_CHANNELS.map((item) => [item.key, item]));

export function getYoukuChannel(channel?: string): YoukuChannelConfig {
  const key = String(channel ?? "").trim();
  return CHANNEL_MAP.get(key) ?? DEFAULT_YOUKU_CHANNEL;
}

export const YOUKU_CHARTS_BY_CHANNEL: Record<YoukuChannelKey, readonly WidgetModuleParamOption[]> = {
  all: [
    { title: "热度榜", value: "6912" },
    { title: "热搜榜", value: "10469" },
  ],
  tv: [
    { title: "热度榜", value: "6906" },
    { title: "必看榜", value: "10390" },
    { title: "7日畅销榜", value: "10423" },
    { title: "年度畅销榜", value: "10422" },
    { title: "热搜榜", value: "10470" },
    { title: "预约榜", value: "9806" },
    { title: "独播榜", value: "6983" },
    { title: "弹幕榜", value: "9053" },
    { title: "古装榜", value: "6992" },
    { title: "甜宠榜", value: "792" },
  ],
  movie: [
    { title: "热度榜", value: "6905" },
    { title: "必看榜", value: "10389" },
    { title: "畅销榜", value: "10419" },
    { title: "热搜榜", value: "10472" },
  ],
  variety: [
    { title: "热度榜", value: "6929" },
    { title: "热搜榜", value: "10471" },
    { title: "预约榜", value: "10055" },
    { title: "弹幕榜", value: "9057" },
    { title: "真人秀榜", value: "350" },
    { title: "德云榜", value: "6933" },
    { title: "搞笑榜", value: "7637" },
    { title: "歌舞榜", value: "7636" },
    { title: "嗑糖榜", value: "7638" },
    { title: "旅行榜", value: "10379" },
  ],
  cartoon: [
    { title: "热度榜", value: "6938" },
    { title: "7日畅销榜", value: "10468" },
    { title: "年度畅销榜", value: "10460" },
    { title: "热搜榜", value: "10473" },
    { title: "新番榜", value: "6943" },
    { title: "国创榜", value: "6942" },
    { title: "男生榜", value: "6941" },
    { title: "热血榜", value: "375" },
  ],
  doco: [
    { title: "热度榜", value: "6899" },
    { title: "纪录片电影榜", value: "6920" },
  ],
  child: [
    { title: "热度榜", value: "6900" },
    { title: "必看榜", value: "10393" },
    { title: "热搜榜", value: "10474" },
  ],
};

export function resolveYoukuChart(channelKey: YoukuChannelKey, chart?: string): WidgetModuleParamOption {
  const options = YOUKU_CHARTS_BY_CHANNEL[channelKey];
  const trimmed = String(chart ?? "").trim();
  return options.find((opt) => opt.value === trimmed) ?? options[0];
}

interface CachedMtopCookie {
  _m_h5_tk: string;
  _m_h5_tk_enc?: string;
}

interface CachedBillboardSession {
  ended: boolean;
  session?: YoukuBillboardSession;
}

function normalizeImageUrl(url?: string): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://")) return `https://${trimmed.slice("http://".length)}`;
  return trimmed;
}

/** 从 MTOP 响应头的 set-cookie 中提取 `_m_h5_tk` 与 `_m_h5_tk_enc`。 */
export function extractMtopCookiesFromHeaders(headers?: Record<string, string>): CachedMtopCookie | null {
  if (!headers) return null;
  const raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
  if (!raw) return null;
  const tkMatch = /(?:^|[,\s;])_m_h5_tk=([^;\s,]+)/.exec(raw);
  if (!tkMatch?.[1]) return null;
  const encMatch = /(?:^|[,\s;])_m_h5_tk_enc=([^;\s,]+)/.exec(raw);
  return {
    _m_h5_tk: tkMatch[1],
    ...(encMatch?.[1] ? { _m_h5_tk_enc: encMatch[1] } : {}),
  };
}

function extractMtopToken(tkCookie?: string): string {
  if (!tkCookie) return "";
  return tkCookie.split("_")[0]?.trim() ?? "";
}

function isTokenError(ret?: readonly string[]): boolean {
  if (!ret?.length) return false;
  return ret.some((entry) => entry.includes("FAIL_SYS_TOKEN"));
}

export function buildYoukuMtopSign(token: string, timestamp: string, dataPayload: string): string {
  return md5Hex(`${token}&${timestamp}&${MTOP_APP_KEY}&${dataPayload}`);
}

function buildFallbackSession(page: number): YoukuBillboardSession {
  return {
    subIndex: (page - 1) * YOUKU_DEFAULT_PAGE_SIZE,
    level: 2,
    index: 1,
    pageId: 8721,
    id: 298348,
    scene: "search_component_paging",
    spmA: "a2h8d",
    spmB: "BANGDAN_BILLBOARD",
    spmC: "drawer1",
    pageName: "page_guidenode_BANGDAN_BILLBOARD",
  };
}

/** 从优酷榜单条目的 tags 中提取更新状态与题材标签。 */
export function parseYoukuTags(tags?: ReadonlyArray<{ uiType?: number; text?: { title?: string } }>): {
  updateStatus?: string;
  genreTitle?: string;
  badge?: string;
} {
  let updateStatus: string | undefined;
  let genreTitle: string | undefined;
  let badge: string | undefined;

  for (const tag of tags ?? []) {
    const title = tag.text?.title?.trim();
    if (!title) continue;
    if (tag.uiType === 1 && !updateStatus) {
      updateStatus = title;
    } else if (tag.uiType === 2 && !genreTitle) {
      genreTitle = title
        .split(/[·/]/)
        .map((part) => part.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(" / ");
    } else if ((tag.uiType === 11 || tag.uiType === 12) && !badge) {
      badge = title;
    }
  }

  return {
    ...(updateStatus ? { updateStatus } : {}),
    ...(genreTitle ? { genreTitle } : {}),
    ...(badge ? { badge } : {}),
  };
}

function itemNodeToRawItem(
  node: YoukuBillboardItemNode,
  rank: number,
  channel: YoukuChannelConfig,
): RawChartItem | null {
  const data = node.data;
  if (!data) return null;

  const nativeId = (data.action?.value || data.trackShow?.id || "").trim();
  const title = data.title.trim();
  if (!nativeId || !title) return null;

  const { updateStatus, genreTitle } = parseYoukuTags(data.tags);

  let mediaType = channel.mediaType;
  if (!mediaType && updateStatus && /[集期话]/.test(updateStatus)) {
    mediaType = "tv";
  }

  const description = data.desc.trim() || undefined;
  const subtitle = data.subtitle.trim() || description || genreTitle || undefined;
  const posterUrl = normalizeImageUrl(data.img);
  const backdropUrl = normalizeImageUrl(data.hImg);

  return {
    platform: "youku",
    nativeId,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(mediaType ? { mediaType } : {}),
    ...(channel.allowMovieFallback ? { allowMovieFallback: true } : {}),
    rank,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(genreTitle ? { genreTitle } : {}),
  };
}

export class YoukuChartClient {
  private readonly fetch = new Fetch({ headers: DEFAULT_HEADERS });

  private async loadCachedCookie(): Promise<void> {
    if (this.fetch.getCookie("_m_h5_tk")) return;
    const cached = await storage.getJson<CachedMtopCookie>(MTOP_COOKIE_CACHE_KEY);
    if (cached?._m_h5_tk) {
      this.fetch.setCookie({
        _m_h5_tk: cached._m_h5_tk,
        ...(cached._m_h5_tk_enc ? { _m_h5_tk_enc: cached._m_h5_tk_enc } : {}),
      });
    }
  }

  private async persistCurrentCookie(headers?: Record<string, string>): Promise<boolean> {
    const parsed = extractMtopCookiesFromHeaders(headers);
    if (parsed) {
      this.fetch.setCookie({
        _m_h5_tk: parsed._m_h5_tk,
        ...(parsed._m_h5_tk_enc ? { _m_h5_tk_enc: parsed._m_h5_tk_enc } : {}),
      });
    }

    const tk = this.fetch.getCookie("_m_h5_tk");
    if (!tk) return false;
    const enc = this.fetch.getCookie("_m_h5_tk_enc");
    await storage.setJson(
      MTOP_COOKIE_CACHE_KEY,
      {
        _m_h5_tk: tk,
        ...(enc ? { _m_h5_tk_enc: enc } : {}),
      },
      { ttl: MTOP_COOKIE_TTL_SECONDS },
    );
    return true;
  }

  private async executeGateway(dataPayload: string): Promise<YoukuGatewayResponse> {
    await this.loadCachedCookie();

    const sendOnce = async () => {
      const t = String(Date.now());
      const token = extractMtopToken(this.fetch.getCookie("_m_h5_tk"));
      const sign = buildYoukuMtopSign(token, t, dataPayload);

      const response = await this.fetch.get(MTOP_GATEWAY_URL, {
        params: {
          jsv: "2.6.1",
          appKey: MTOP_APP_KEY,
          t,
          sign,
          api: MTOP_API,
          v: MTOP_VERSION,
          dataType: "json",
          type: "originaljson",
          data: dataPayload,
        },
        schema: youkuGatewayResponseSchema,
        successStatus: [200],
      });

      const updated = await this.persistCurrentCookie(response.headers);
      return { data: response.data ?? { ret: [] }, updated };
    };

    const first = await sendOnce();
    if (isTokenError(first.data.ret) && first.updated) {
      const retry = await sendOnce();
      return retry.data;
    }
    return first.data;
  }

  async fetchChart(channelKey: YoukuChannelKey, chartValue: string, page: number): Promise<RawChartItem[]> {
    const channel = getYoukuChannel(channelKey);
    const chartOption = resolveYoukuChart(channel.key, chartValue);
    const billboardId = Number(chartOption.value);
    if (!Number.isSafeInteger(billboardId) || billboardId <= 0) {
      return [];
    }

    const pageCacheKey = `charts:youku:billboard:${channel.key}:${billboardId}:${page}`;
    const cachedItems = await storage.getJson<RawChartItem[]>(pageCacheKey);
    if (cachedItems) {
      return cachedItems;
    }

    let requestSession: YoukuBillboardSession | undefined;
    if (page > 1) {
      const sessionKey = `charts:youku:session:${billboardId}:${page}`;
      const cachedSession = await storage.getJson<CachedBillboardSession>(sessionKey);
      if (cachedSession?.ended) {
        return [];
      }
      requestSession = cachedSession?.session ?? buildFallbackSession(page);
    }

    const paramsPayload: Record<string, unknown> = {
      debug: 0,
      appPackageKey: "com.youku.pcweb",
      appPackageId: "com.youku.pcweb",
      reqSubNode: 1,
      gray: "0",
      pageNo: page,
      bizKey: "kuflix_node_page",
      showNodeList: 0,
      nodeKey: "BANGDAN_BILLBOARD",
      appKey: MTOP_APP_KEY,
      // 优酷 PC Web 前端默认传 127.0.0.1，避免海外出口 IP 触发版权过滤导致榜单条目缺失。
      ip: "127.0.0.1",
      bizContext: JSON.stringify({ clarity: "4", billboardId }),
    };

    if (requestSession) {
      paramsPayload.session = JSON.stringify(requestSession);
    }

    const dataPayload = JSON.stringify({
      ms_codes: MTOP_MS_CODE,
      params: JSON.stringify(paramsPayload),
      system_info: SYSTEM_INFO,
    });

    const response = await this.executeGateway(dataPayload);
    const grid = extractYoukuGridNode(response, page);
    const nodes = grid?.nodes ?? [];

    const nextSessionKey = `charts:youku:session:${billboardId}:${page + 1}`;
    if (grid?.more === false || nodes.length === 0) {
      await storage.setJson(nextSessionKey, { ended: true } satisfies CachedBillboardSession, {
        ttl: TTL_5_MINUTES,
      });
    } else if (grid?.data?.session) {
      await storage.setJson(
        nextSessionKey,
        { ended: false, session: grid.data.session } satisfies CachedBillboardSession,
        { ttl: TTL_5_MINUTES },
      );
    }

    const startOffset = page > 1 ? (requestSession?.subIndex ?? (page - 1) * YOUKU_DEFAULT_PAGE_SIZE) : 0;
    const results: RawChartItem[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const mapped = itemNodeToRawItem(nodes[i], startOffset + i + 1, channel);
      if (mapped) results.push(mapped);
    }

    if (results.length > 0 || grid !== null) {
      await storage.setJson(pageCacheKey, results, { ttl: TTL_5_MINUTES });
    }
    return results;
  }
}
