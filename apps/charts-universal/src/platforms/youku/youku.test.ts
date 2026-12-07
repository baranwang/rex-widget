import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../../index";
import { parseGlobalConfig } from "../../libs/config";
import { initializeFetchAdapter } from "../../libs/fetch";
import {
  buildYoukuMtopSign,
  extractMtopCookiesFromHeaders,
  fetchYoukuChartVideoItems,
  getYoukuChartOptions,
  parseYoukuTags,
  YOUKU_CHANNEL_OPTIONS,
  YoukuChartClient,
} from "./index";

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };
const httpGetMock = rs.fn();
const httpPostMock = rs.fn();
let tmdbGetMock: ReturnType<typeof rs.spyOn>;

const makeTokenEmptyResponse = () => ({
  statusCode: 200,
  headers: {
    "set-cookie":
      "_m_h5_tk=57feed3eb499c842543d1426a51c7afe_1796636034042; Path=/; Domain=.youku.com; Expires=Tue, 08 Dec 2026 08:00:00 GMT, _m_h5_tk_enc=e81fbaebe8b3eb326293ef11ef14a72f; Path=/; Domain=.youku.com",
  },
  data: {
    ret: ["FAIL_SYS_TOKEN_EMPTY::令牌为空"],
    data: {},
  },
});

const makePage1TvResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    ret: ["SUCCESS::调用成功"],
    data: {
      "2019041100": {
        data: {
          level: -1,
          nodes: [
            {
              level: 0,
              nodes: [
                {
                  level: 1,
                  nodes: [
                    {
                      level: 2,
                      more: true,
                      typeName: "KU_FLIX_V_GRID_BILLOARD_COMPONENT",
                      data: {
                        session: {
                          subIndex: 15,
                          level: 2,
                          index: 1,
                          pageId: 8721,
                          id: 298348,
                          scene: "search_component_paging",
                        },
                      },
                      nodes: [
                        {
                          id: 780546,
                          level: 3,
                          data: {
                            title: "疾风劲草",
                            desc: "特工沈放诈死隐匿多年，重返谍局反手制敌。",
                            img: "http://liangcang-material.alicdn.com/prod/upload/poster1.webp.jpg",
                            hImg: "//liangcang-material.alicdn.com/prod/upload/backdrop1.webp.jpg",
                            tags: [
                              { uiType: 11, text: { title: "限免中" } },
                              { uiType: 1, text: { title: "限免03-04集" } },
                              { uiType: 2, text: { title: "悬疑 · 罪案" } },
                            ],
                            action: {
                              type: "JUMP_TO_SHOW",
                              value: "dcaa495078654e40b194",
                            },
                            trackShow: {
                              id: "dcaa495078654e40b194",
                            },
                          },
                        },
                        {
                          id: 650851,
                          level: 3,
                          data: {
                            title: "谷雨",
                            img: "https://liangcang-material.alicdn.com/prod/upload/poster2.webp.jpg",
                            tags: [
                              { uiType: 12, text: { title: "独播" } },
                              { uiType: 1, text: { title: "30集全" } },
                              { uiType: 2, text: { title: "悬疑 · 罪案" } },
                            ],
                            action: {
                              type: "JUMP_TO_SHOW",
                              value: "aedc393daa324207acea",
                            },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  },
});

const makePage2TvResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    ret: ["SUCCESS::调用成功"],
    data: {
      "2019041100": {
        data: {
          more: false,
          nodes: [
            {
              id: 736526,
              level: 3,
              data: {
                title: "嫁金钗",
                img: "http://liangcang-material.alicdn.com/prod/upload/poster3.webp.jpg",
                tags: [
                  { uiType: 1, text: { title: "30集全" } },
                  { uiType: 2, text: { title: "古装 · 爱情" } },
                ],
                action: {
                  type: "JUMP_TO_SHOW",
                  value: "bcaa87c7834c46f99e7b",
                },
              },
            },
          ],
        },
      },
    },
  },
});

const makeAllChannelResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    ret: ["SUCCESS::调用成功"],
    data: {
      "2019041100": {
        data: {
          nodes: [
            {
              nodes: [
                {
                  nodes: [
                    {
                      more: false,
                      typeName: "KU_FLIX_V_GRID_BILLOARD_COMPONENT",
                      nodes: [
                        {
                          data: {
                            title: "疾风劲草",
                            tags: [
                              { uiType: 1, text: { title: "限免03-04集" } },
                              { uiType: 2, text: { title: "悬疑 · 罪案" } },
                            ],
                            action: { value: "dcaa495078654e40b194" },
                          },
                        },
                        {
                          data: {
                            title: "欢迎来龙餐馆",
                            tags: [
                              { uiType: 12, text: { title: "VIP" } },
                              { uiType: 2, text: { title: "剧情 · 战争" } },
                            ],
                            action: { value: "defb2de92bf046259ffb" },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  },
});

beforeEach(() => {
  Widget.storage.clear();
  httpGetMock.mockReset();
  httpPostMock.mockReset();
  initializeFetchAdapter({ get: httpGetMock, post: httpPostMock });
  tmdbGetMock = rs.spyOn(Widget.tmdb, "get");
});

afterEach(() => {
  rs.restoreAllMocks();
  initializeFetchAdapter(realAdapter);
});

describe("Youku charts", () => {
  test("exposes 7 channels and channel-specific billboard options", () => {
    expect(YOUKU_CHANNEL_OPTIONS.map((item) => item.value)).toEqual([
      "all",
      "tv",
      "movie",
      "variety",
      "cartoon",
      "doco",
      "child",
    ]);
    expect(getYoukuChartOptions("tv").some((opt) => opt.value === "6906" && opt.title === "热度榜")).toBe(true);
    expect(getYoukuChartOptions("movie").some((opt) => opt.value === "6905")).toBe(true);
    expect(getYoukuChartOptions("doco").some((opt) => opt.value === "6899")).toBe(true);
    expect(getYoukuChartOptions("unknown")).toEqual(getYoukuChartOptions("tv"));
  });

  test("extracts MTOP cookies and tags cleanly", () => {
    expect(
      extractMtopCookiesFromHeaders({
        "set-cookie":
          "_m_h5_tk=abc123_1796636034042; Path=/; Expires=Tue, 08 Dec 2026 08:00:00 GMT, _m_h5_tk_enc=enc456; Path=/",
      }),
    ).toEqual({
      _m_h5_tk: "abc123_1796636034042",
      _m_h5_tk_enc: "enc456",
    });

    expect(
      parseYoukuTags([
        { uiType: 11, text: { title: "限免中" } },
        { uiType: 1, text: { title: "限免03-04集" } },
        { uiType: 2, text: { title: "悬疑 · 罪案" } },
      ]),
    ).toEqual({
      updateStatus: "限免03-04集",
      genreTitle: "悬疑 / 罪案",
      badge: "限免中",
    });
  });

  test("performs 2-step MTOP token handshake, signs retry, and paginates with cached session", async () => {
    httpGetMock
      .mockResolvedValueOnce(makeTokenEmptyResponse())
      .mockResolvedValueOnce(makePage1TvResponse())
      .mockResolvedValueOnce(makePage2TvResponse());

    const client = new YoukuChartClient();
    const page1 = await client.fetchChart("tv", "6906", 1);

    expect(httpGetMock).toHaveBeenCalledTimes(2);
    const secondUrl = new URL(httpGetMock.mock.calls[1][0] as string);
    const secondData = secondUrl.searchParams.get("data") ?? "";
    const secondT = secondUrl.searchParams.get("t") ?? "";
    expect(secondUrl.searchParams.get("sign")).toBe(
      buildYoukuMtopSign("57feed3eb499c842543d1426a51c7afe", secondT, secondData),
    );
    expect(httpGetMock.mock.calls[1][1]?.headers?.Cookie).toContain("_m_h5_tk=57feed3eb499c842543d1426a51c7afe");

    expect(page1).toEqual([
      {
        platform: "youku",
        nativeId: "dcaa495078654e40b194",
        title: "疾风劲草",
        subtitle: "特工沈放诈死隐匿多年，重返谍局反手制敌。",
        description: "特工沈放诈死隐匿多年，重返谍局反手制敌。",
        mediaType: "tv",
        rank: 1,
        posterUrl: "https://liangcang-material.alicdn.com/prod/upload/poster1.webp.jpg",
        backdropUrl: "https://liangcang-material.alicdn.com/prod/upload/backdrop1.webp.jpg",
        genreTitle: "悬疑 / 罪案",
      },
      {
        platform: "youku",
        nativeId: "aedc393daa324207acea",
        title: "谷雨",
        subtitle: "悬疑 / 罪案",
        mediaType: "tv",
        rank: 2,
        posterUrl: "https://liangcang-material.alicdn.com/prod/upload/poster2.webp.jpg",
        genreTitle: "悬疑 / 罪案",
      },
    ]);

    // Page 2 reuses cached MTOP cookie (single HTTP call) and cached page-1 session (subIndex=15)
    const page2 = await client.fetchChart("tv", "6906", 2);
    expect(httpGetMock).toHaveBeenCalledTimes(3);
    const page2Url = new URL(httpGetMock.mock.calls[2][0] as string);
    const page2Payload = JSON.parse(page2Url.searchParams.get("data") ?? "{}") as { params?: string };
    const page2Inner = JSON.parse(page2Payload.params ?? "{}") as { pageNo?: number; session?: string };
    expect(page2Inner.pageNo).toBe(2);
    expect(JSON.parse(page2Inner.session ?? "{}")).toMatchObject({ subIndex: 15 });

    expect(page2).toHaveLength(1);
    expect(page2[0]).toMatchObject({
      nativeId: "bcaa87c7834c46f99e7b",
      title: "嫁金钗",
      rank: 16,
    });

    // Page 3 immediately returns [] because page 2 returned more=false
    const page3 = await client.fetchChart("tv", "6906", 3);
    expect(page3).toEqual([]);
    expect(httpGetMock).toHaveBeenCalledTimes(3);
  });

  test("infers tv mediaType on all channel when episode/issue tag is present", async () => {
    httpGetMock.mockResolvedValueOnce(makeTokenEmptyResponse()).mockResolvedValueOnce(makeAllChannelResponse());

    const client = new YoukuChartClient();
    const items = await client.fetchChart("all", "6912", 1);

    expect(items[0]).toMatchObject({ title: "疾风劲草", mediaType: "tv" });
    expect(items[1]).toMatchObject({ title: "欢迎来龙餐馆" });
    expect(items[1].mediaType).toBeUndefined();
  });

  test("resolves Youku billboard items via MediaRef into VideoItems", async () => {
    httpGetMock.mockResolvedValueOnce(makeTokenEmptyResponse()).mockResolvedValueOnce(makePage1TvResponse());
    httpPostMock.mockResolvedValueOnce({
      statusCode: 200,
      headers: {},
      data: {
        results: [
          {
            ref: { platform: { platform: "PLATFORM_YOUKU", nativeId: "dcaa495078654e40b194" } },
            success: {
              items: [
                {
                  document: {
                    media: {
                      id: "m-dcaa495078654e40b194",
                      type: "MEDIA_TYPE_TV",
                      baseline: "tmdb",
                      snapshot: { title: "疾风劲草", type: "MEDIA_TYPE_TV" },
                    },
                    externalIds: [{ namespace: "tmdb", nativeId: "tv:300101" }],
                    variants: [],
                    associations: [],
                  },
                },
              ],
            },
          },
          {
            ref: { platform: { platform: "PLATFORM_YOUKU", nativeId: "aedc393daa324207acea" } },
            success: {
              items: [
                {
                  document: {
                    media: {
                      id: "m-aedc393daa324207acea",
                      type: "MEDIA_TYPE_TV",
                      baseline: "tmdb",
                      snapshot: { title: "谷雨", type: "MEDIA_TYPE_TV" },
                    },
                    externalIds: [{ namespace: "tmdb", nativeId: "tv:300102" }],
                    variants: [],
                    associations: [],
                  },
                },
              ],
            },
          },
        ],
      },
    });
    tmdbGetMock
      .mockResolvedValueOnce({
        id: 300101,
        name: "疾风劲草",
        first_air_date: "2026-12-01",
        vote_average: 8.2,
        poster_path: "/jifeng.jpg",
      })
      .mockResolvedValueOnce({
        id: 300102,
        name: "谷雨",
        first_air_date: "2026-11-15",
        vote_average: 7.9,
        poster_path: "/guyu.jpg",
      });

    const items = await fetchYoukuChartVideoItems(
      { channel: "tv", chart: "6906", page: 1 },
      parseGlobalConfig({ language: "zh-CN", "global.mediaRef.apiKey": "test-key" }),
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 300101,
      type: "tmdb",
      mediaType: "tv",
      title: "疾风劲草",
    });
    expect(items[1]).toMatchObject({
      id: 300102,
      type: "tmdb",
      mediaType: "tv",
      title: "谷雨",
    });
  });
});
