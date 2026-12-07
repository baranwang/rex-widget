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
        'global.tmdb.skipUnmatched': 'true' | 'false';
        /**
         * MediaRef API Key
         * @description 留空使用内置 key；填写后改用自己的 key
         * @default ''
         */
        'global.mediaRef.apiKey': string;
    }
}

//#region tencent
/** Params of 腾讯视频 */
interface LoadTencentChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
    /**
     * 频道
     * @default 'tv'
     */
    channel: 'all' | 'tv' | 'movie' | 'variety' | 'cartoon' | 'doco' | 'child';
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
interface LoadTencentChartsReturnType extends Array<VideoItem> {
}

/**
 * 腾讯视频
 * @description 热播榜、飙升榜、热搜榜与分类榜单
 */
declare let loadTencentCharts: (params: LoadTencentChartsParams) => LoadTencentChartsReturnType | Promise<LoadTencentChartsReturnType>;
//#endregion tencent

//#region iqiyi
/** Params of 爱奇艺 */
interface LoadIqiyiChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
    /**
     * 频道
     * @default 'tv'
     */
    channel: 'all' | 'tv' | 'movie' | 'variety' | 'cartoon' | 'doco' | 'child';
    /**
     * 榜单
     * @default '0'
     */
    chart: string;
    /**
     * 页码
     * @default '1'
     */
    page: string;
}

/** Return Type of 爱奇艺 */
interface LoadIqiyiChartsReturnType extends Array<VideoItem> {
}

/**
 * 爱奇艺
 * @description 热播榜、飙升榜、必看榜、高分榜与题材榜
 */
declare let loadIqiyiCharts: (params: LoadIqiyiChartsParams) => LoadIqiyiChartsReturnType | Promise<LoadIqiyiChartsReturnType>;
//#endregion iqiyi

//#region youku
/** Params of 优酷视频 */
interface LoadYoukuChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
    /**
     * 频道
     * @default 'tv'
     */
    channel: 'all' | 'tv' | 'movie' | 'variety' | 'cartoon' | 'doco' | 'child';
    /**
     * 榜单
     * @default '6906'
     */
    chart: string;
    /**
     * 页码
     * @default '1'
     */
    page: string;
}

/** Return Type of 优酷视频 */
interface LoadYoukuChartsReturnType extends Array<VideoItem> {
}

/**
 * 优酷视频
 * @description 热度榜、必看榜、畅销榜、热搜榜与分类榜单
 */
declare let loadYoukuCharts: (params: LoadYoukuChartsParams) => LoadYoukuChartsReturnType | Promise<LoadYoukuChartsReturnType>;
//#endregion youku

//#region mgtv
/** Params of 芒果 TV */
interface LoadMgtvChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
    /**
     * 频道
     * @default 'tv'
     */
    channel: 'tv' | 'variety' | 'movie' | 'cartoon' | 'doco' | 'child';
    /**
     * 榜单
     * @default 'pianku:c2:a1:a1:a1'
     */
    chart: string;
    /**
     * 页码
     * @default '1'
     */
    page: string;
}

/** Return Type of 芒果 TV */
interface LoadMgtvChartsReturnType extends Array<VideoItem> {
}

/**
 * 芒果 TV
 * @description 热播榜、王牌节目、最新榜与题材榜单
 */
declare let loadMgtvCharts: (params: LoadMgtvChartsParams) => LoadMgtvChartsReturnType | Promise<LoadMgtvChartsReturnType>;
//#endregion mgtv

//#region bilibili
/** Params of 哔哩哔哩 */
interface LoadBilibiliChartsParams extends BaranwangChartsUniversal.GlobalParams, VideoListParams {
    /**
     * 频道
     * @default 'bangumi'
     */
    channel: 'bangumi' | 'guochuang' | 'movie' | 'tv' | 'doco' | 'variety';
    /**
     * 榜单
     * @default 'rank:3'
     */
    chart: string;
    /**
     * 页码
     * @default '1'
     */
    page: string;
}

/** Return Type of 哔哩哔哩 */
interface LoadBilibiliChartsReturnType extends Array<VideoItem> {
}

/**
 * 哔哩哔哩
 * @description 番剧、国创、电影、剧集、纪录片与综艺热播/高分榜
 */
declare let loadBilibiliCharts: (params: LoadBilibiliChartsParams) => LoadBilibiliChartsReturnType | Promise<LoadBilibiliChartsReturnType>;
//#endregion bilibili

//#region dynamicOptions:loadTencentChartOptions
/** Dynamic options loader: loadTencentChartOptions */
declare let loadTencentChartOptions: (params: LoadTencentChartsParams) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadTencentChartOptions

//#region dynamicOptions:loadIqiyiChartOptions
/** Dynamic options loader: loadIqiyiChartOptions */
declare let loadIqiyiChartOptions: (params: LoadIqiyiChartsParams) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadIqiyiChartOptions

//#region dynamicOptions:loadYoukuChartOptions
/** Dynamic options loader: loadYoukuChartOptions */
declare let loadYoukuChartOptions: (params: LoadYoukuChartsParams) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadYoukuChartOptions

//#region dynamicOptions:loadMgtvChartOptions
/** Dynamic options loader: loadMgtvChartOptions */
declare let loadMgtvChartOptions: (params: LoadMgtvChartsParams) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadMgtvChartOptions

//#region dynamicOptions:loadBilibiliChartOptions
/** Dynamic options loader: loadBilibiliChartOptions */
declare let loadBilibiliChartOptions: (params: LoadBilibiliChartsParams) => Array<WidgetModuleParamOption> | Promise<Array<WidgetModuleParamOption>>;
//#endregion dynamicOptions:loadBilibiliChartOptions
