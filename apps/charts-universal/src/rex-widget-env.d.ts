/// <reference types='@rexnow/libs/env' />
declare namespace BaranwangChartsUniversal {
  interface GlobalParams {
    /** 语言 */
    language: string;
    /**
     * 跳过未匹配 TMDB 的条目
     * @description 开启后仅展示匹配到 TMDB 的影视条目；关闭后会以平台信息保留未匹配条目
     * @default 'true'
     */
    "global.tmdb.skipUnmatched": "true" | "false";
    /**
     * MediaRef API Key
     * @description 留空使用内置 key；填写后改用自己的 key
     * @default ''
     */
    "global.mediaRef.apiKey": string;
  }
}

//#region tencent
/** Params of 腾讯视频 */
interface LoadTencentChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
  /**
   * 频道
   * @default 'tv'
   */
  channel: "all" | "tv" | "movie" | "variety" | "cartoon" | "doco" | "child";
  /**
   * 榜单
   * @default 'hot_rank:HotPlay'
   */
  chart: string;
  /**
   * 页码
   * @default '1'
   */
  page: string;
}

/** Return Type of 腾讯视频 */
interface LoadTencentChartsReturnType extends Array<VideoItem> {}

/**
 * 腾讯视频
 * @description 热播榜、飙升榜、热搜榜与分类榜单
 */
declare let loadTencentCharts: (
  params: LoadTencentChartsParams,
) => LoadTencentChartsReturnType | Promise<LoadTencentChartsReturnType>;
//#endregion tencent

//#region dynamicOptions:loadTencentChartOptions
/** Dynamic options loader: loadTencentChartOptions */
declare let loadTencentChartOptions: (
  params: LoadTencentChartsParams,
) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadTencentChartOptions
