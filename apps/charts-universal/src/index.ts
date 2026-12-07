// 必须最先导入：Rex 运行时没有 Text Encoding API，protobuf 加载时就要用。
import "./libs/text-encoding";
import "./libs/fetch";
import { loadStoredFallbackDetail } from "./core/resolver";
import { parseGlobalConfig, parsePage } from "./libs/config";
import { BILIBILI_CHANNEL_OPTIONS, fetchBilibiliChartVideoItems, getBilibiliChartOptions } from "./platforms/bilibili";
import { fetchIqiyiChartVideoItems, getIqiyiChartOptions, IQIYI_CHANNEL_OPTIONS } from "./platforms/iqiyi";
import { fetchMgtvChartVideoItems, getMgtvChartOptions, MGTV_CHANNEL_OPTIONS } from "./platforms/mgtv";
import { fetchTencentChartVideoItems, getTencentChartOptions, TENCENT_CHANNEL_OPTIONS } from "./platforms/tencent";
import { fetchYoukuChartVideoItems, getYoukuChartOptions, YOUKU_CHANNEL_OPTIONS } from "./platforms/youku";

if (import.meta.rstest) {
  for (const name of [
    "WidgetMetadata",
    "loadTencentCharts",
    "loadTencentChartOptions",
    "loadIqiyiCharts",
    "loadIqiyiChartOptions",
    "loadYoukuCharts",
    "loadYoukuChartOptions",
    "loadMgtvCharts",
    "loadMgtvChartOptions",
    "loadBilibiliCharts",
    "loadBilibiliChartOptions",
    "loadDetail",
  ]) {
    if (!(name in globalThis)) {
      Object.defineProperty(globalThis, name, {
        value: undefined,
        writable: true,
        configurable: true,
      });
    }
  }
}

const widgetVersion = (() => {
  if (process.env.NODE_ENV === "production") {
    return process.env.PACKAGE_VERSION || "0.1.0";
  }
  const date = new Date();
  return `0.0.0-${[date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]
    .map((item) => item.toString().padStart(2, "0"))
    .join("")}`;
})();

const i18n = {
  "zh-Hant": {
    通用榜单: "通用排行榜",
    腾讯视频: "騰訊視頻",
    爱奇艺: "愛奇藝",
    优酷视频: "優酷視頻",
    "芒果 TV": "芒果 TV",
    哔哩哔哩: "嗶哩嗶哩",
    频道: "頻道",
    榜单: "排行榜",
    页码: "頁碼",
    语言: "語言",
    全站: "全站",
    电视剧: "電視劇",
    电影: "電影",
    综艺: "綜藝",
    动漫: "動漫",
    番剧: "番劇",
    国创: "國創",
    纪录片: "紀錄片",
    少儿: "少兒",
    "跳过未匹配 TMDB 的条目": "略過未匹配 TMDB 的項目",
    开启: "開啟",
    关闭: "關閉",
  },
  en: {
    通用榜单: "Universal Charts",
    腾讯视频: "Tencent Video",
    爱奇艺: "iQIYI",
    优酷视频: "Youku",
    "芒果 TV": "Mango TV",
    哔哩哔哩: "Bilibili",
    频道: "Channel",
    榜单: "Chart",
    页码: "Page",
    语言: "Language",
    全站: "All",
    电视剧: "TV Shows",
    电影: "Movies",
    综艺: "Variety",
    动漫: "Anime",
    番剧: "Anime",
    国创: "Donghua",
    纪录片: "Documentary",
    少儿: "Kids",
    "跳过未匹配 TMDB 的条目": "Skip unmatched TMDB items",
    开启: "On",
    关闭: "Off",
  },
};

WidgetMetadata = {
  id: "baranwang.charts.universal",
  title: process.env.NODE_ENV === "production" ? "通用榜单" : "通用榜单 (测试)",
  description: "通用影视榜单插件，支持腾讯视频、爱奇艺、优酷视频、芒果 TV、哔哩哔哩等主流视频平台热门榜单",
  author: "Baran",
  version: widgetVersion,
  site: "https://github.com/baranwang/rex-widget/tree/main/apps/charts-universal",
  iconurl: "https://fastly.jsdelivr.net/gh/baranwang/rex-widget@main/apps/charts-universal/assets/icon.png",
  requiredVersion: "0.0.6",
  i18n,
  globalParams: [
    {
      name: "language",
      title: "语言",
      type: "language",
    },
    {
      name: "global.tmdb.skipUnmatched",
      title: "跳过未匹配 TMDB 的条目",
      description: "开启后仅展示匹配到 TMDB 的影视条目；关闭后会以平台信息保留未匹配条目",
      value: "true",
      type: "enumeration",
      enumOptions: [
        { title: "开启", value: "true" },
        { title: "关闭", value: "false" },
      ],
    },
    {
      name: "global.mediaRef.apiKey",
      title: "MediaRef API Key",
      description: "留空使用内置 key；填写后改用自己的 key",
      value: "",
      type: "input",
    },
  ],
  modules: [
    {
      id: "tencent",
      title: "腾讯视频",
      subtitle: "热播榜、飙升榜、热搜榜与分类榜单",
      functionName: "loadTencentCharts",
      cacheDuration: 1800,
      params: [
        {
          name: "channel",
          title: "频道",
          type: "enumeration",
          value: "tv",
          enumOptions: TENCENT_CHANNEL_OPTIONS,
        },
        {
          name: "chart",
          title: "榜单",
          type: "enumeration",
          value: "hot_rank:HotPlay",
          dynamicOptions: {
            functionName: "loadTencentChartOptions",
            dependsOn: ["channel"],
          },
        },
        {
          name: "page",
          title: "页码",
          type: "page",
          value: "1",
        },
      ],
    },
    {
      id: "iqiyi",
      title: "爱奇艺",
      subtitle: "热播榜、飙升榜、必看榜、高分榜与题材榜",
      functionName: "loadIqiyiCharts",
      cacheDuration: 1800,
      params: [
        {
          name: "channel",
          title: "频道",
          type: "enumeration",
          value: "tv",
          enumOptions: IQIYI_CHANNEL_OPTIONS,
        },
        {
          name: "chart",
          title: "榜单",
          type: "enumeration",
          value: "0",
          dynamicOptions: {
            functionName: "loadIqiyiChartOptions",
            dependsOn: ["channel"],
          },
        },
        {
          name: "page",
          title: "页码",
          type: "page",
          value: "1",
        },
      ],
    },
    {
      id: "youku",
      title: "优酷视频",
      subtitle: "热度榜、必看榜、畅销榜、热搜榜与分类榜单",
      functionName: "loadYoukuCharts",
      cacheDuration: 1800,
      params: [
        {
          name: "channel",
          title: "频道",
          type: "enumeration",
          value: "tv",
          enumOptions: YOUKU_CHANNEL_OPTIONS,
        },
        {
          name: "chart",
          title: "榜单",
          type: "enumeration",
          value: "6906",
          dynamicOptions: {
            functionName: "loadYoukuChartOptions",
            dependsOn: ["channel"],
          },
        },
        {
          name: "page",
          title: "页码",
          type: "page",
          value: "1",
        },
      ],
    },
    {
      id: "mgtv",
      title: "芒果 TV",
      subtitle: "热播榜、王牌节目、最新榜与题材榜单",
      functionName: "loadMgtvCharts",
      cacheDuration: 1800,
      params: [
        {
          name: "channel",
          title: "频道",
          type: "enumeration",
          value: "tv",
          enumOptions: MGTV_CHANNEL_OPTIONS,
        },
        {
          name: "chart",
          title: "榜单",
          type: "enumeration",
          value: "pianku:c2:a1:a1:a1",
          dynamicOptions: {
            functionName: "loadMgtvChartOptions",
            dependsOn: ["channel"],
          },
        },
        {
          name: "page",
          title: "页码",
          type: "page",
          value: "1",
        },
      ],
    },
    {
      id: "bilibili",
      title: "哔哩哔哩",
      subtitle: "番剧、国创、电影、剧集、纪录片与综艺热播/高分榜",
      functionName: "loadBilibiliCharts",
      cacheDuration: 1800,
      params: [
        {
          name: "channel",
          title: "频道",
          type: "enumeration",
          value: "bangumi",
          enumOptions: BILIBILI_CHANNEL_OPTIONS,
        },
        {
          name: "chart",
          title: "榜单",
          type: "enumeration",
          value: "rank:3",
          dynamicOptions: {
            functionName: "loadBilibiliChartOptions",
            dependsOn: ["channel"],
          },
        },
        {
          name: "page",
          title: "页码",
          type: "page",
          value: "1",
        },
      ],
    },
  ],
};

loadTencentChartOptions = (params) => getTencentChartOptions(params?.channel);

loadTencentCharts = async (params) => {
  const config = parseGlobalConfig(params as unknown as Record<string, unknown>);
  const page = parsePage(params.page);
  return fetchTencentChartVideoItems(
    {
      channel: params.channel,
      chart: params.chart,
      page,
    },
    config,
  );
};

loadIqiyiChartOptions = (params) => getIqiyiChartOptions(params?.channel);

loadIqiyiCharts = async (params) => {
  const config = parseGlobalConfig(params as unknown as Record<string, unknown>);
  const page = parsePage(params.page);
  return fetchIqiyiChartVideoItems(
    {
      channel: params.channel,
      chart: params.chart,
      page,
    },
    config,
  );
};

loadYoukuChartOptions = (params) => getYoukuChartOptions(params?.channel);

loadYoukuCharts = async (params) => {
  const config = parseGlobalConfig(params as unknown as Record<string, unknown>);
  const page = parsePage(params.page);
  return fetchYoukuChartVideoItems(
    {
      channel: params.channel,
      chart: params.chart,
      page,
    },
    config,
  );
};

loadMgtvChartOptions = (params) => getMgtvChartOptions(params?.channel);

loadMgtvCharts = async (params) => {
  const config = parseGlobalConfig(params as unknown as Record<string, unknown>);
  const page = parsePage(params.page);
  return fetchMgtvChartVideoItems(
    {
      channel: params.channel,
      chart: params.chart,
      page,
    },
    config,
  );
};

loadBilibiliChartOptions = (params) => getBilibiliChartOptions(params?.channel);

loadBilibiliCharts = async (params) => {
  const config = parseGlobalConfig(params as unknown as Record<string, unknown>);
  const page = parsePage(params.page);
  return fetchBilibiliChartVideoItems(
    {
      channel: params.channel,
      chart: params.chart,
      page,
    },
    config,
  );
};

loadDetail = async (link) => {
  const cached = await loadStoredFallbackDetail(link);
  return cached ?? [];
};

if (import.meta.rstest) {
  const { expect, test } = import.meta.rstest;

  test("registers widget metadata and entrypoints", () => {
    expect(WidgetMetadata.id).toBe("baranwang.charts.universal");
    expect(typeof loadTencentCharts).toBe("function");
    expect(typeof loadTencentChartOptions).toBe("function");
    expect(typeof loadIqiyiCharts).toBe("function");
    expect(typeof loadIqiyiChartOptions).toBe("function");
    expect(typeof loadYoukuCharts).toBe("function");
    expect(typeof loadYoukuChartOptions).toBe("function");
    expect(typeof loadMgtvCharts).toBe("function");
    expect(typeof loadMgtvChartOptions).toBe("function");
    expect(typeof loadBilibiliCharts).toBe("function");
    expect(typeof loadBilibiliChartOptions).toBe("function");
    expect(typeof loadDetail).toBe("function");
  });

  test("registers skipUnmatched global toggle", () => {
    const option = WidgetMetadata.globalParams?.find((param) => param.name === "global.tmdb.skipUnmatched");
    expect(option).toMatchObject({
      name: "global.tmdb.skipUnmatched",
      value: "true",
      type: "enumeration",
      enumOptions: [
        { title: "开启", value: "true" },
        { title: "关闭", value: "false" },
      ],
    });
  });
}
