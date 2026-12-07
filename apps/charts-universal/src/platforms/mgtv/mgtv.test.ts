import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../../index";
import { parseGlobalConfig } from "../../libs/config";
import { initializeFetchAdapter } from "../../libs/fetch";
import {
  fetchMgtvChartVideoItems,
  getMgtvChartOptions,
  MGTV_CHANNEL_OPTIONS,
  MgtvChartClient,
  resolveMgtvChart,
} from "./index";

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };
const httpGetMock = rs.fn();
const httpPostMock = rs.fn();
let tmdbGetMock: ReturnType<typeof rs.spyOn>;

const makePiankuTvResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    code: 200,
    msg: "success",
    data: {
      hasMore: true,
      totalHits: 753,
      hitDocs: [
        {
          clipId: "919355",
          title: "天命·成凰",
          subtitle: "孙晨竣,林柒予,王子禾,王欢",
          story: "双生姐妹复仇权谋故事",
          img: "http://1img.hitv.com/preview/sp_images/poster1.jpg",
          imgUrlH: "//0img.hitv.com/preview/sp_images/backdrop1.jpg",
          updateInfo: "全24集",
          year: "2026",
          kind: ["芒果出品", "古装", "爱情"],
          rightCorner: { text: "VIP" },
        },
        {
          clipId: 749276,
          title: "良陈美锦",
          story: "",
          img: "https://1img.hitv.com/preview/sp_images/poster2.jpg",
          updateInfo: "全40集",
          year: 2026,
          kind: ["古装", "爱情"],
        },
      ],
    },
  },
});

const makeDynamicTvResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    code: 200,
    data: [
      {
        moduleTitle: "热播剧集",
        DSLList: [
          {
            data: {
              items: [
                {
                  jumpId: "912602",
                  name: "不夜港",
                  subName: "落难夫妻丛林挑动爱意",
                  updateInfo: "更新至18集",
                  imageV: "http://1img.hitv.com/preview/sp_images/buyegang.jpg",
                  imageH: "https://1vimg.hitv.com/backdrop.jpg",
                },
                {
                  jumpId: "749276",
                  name: "良陈美锦·花絮",
                  updateInfo: "",
                },
                {
                  jumpId: "912602",
                  name: "不夜港",
                  updateInfo: "更新至18集",
                },
              ],
            },
          },
        ],
      },
    ],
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

describe("MGTV charts", () => {
  test("exposes 6 channels and resolves channel-specific chart options", () => {
    expect(MGTV_CHANNEL_OPTIONS.map((item) => item.value)).toEqual([
      "tv",
      "variety",
      "movie",
      "cartoon",
      "doco",
      "child",
    ]);
    expect(getMgtvChartOptions("variety").some((opt) => opt.value === "dc:6:王牌节目")).toBe(true);
    expect(getMgtvChartOptions("movie").some((opt) => opt.value === "pianku:c2:a1:a1:182")).toBe(true);
    expect(resolveMgtvChart("tv", "pianku:c2:a1:a1:182").value).toBe("pianku:c2:a1:a1:a1");
  });

  test("fetches pianku paginated chart with clipId, year, genres, and HTTPS posters", async () => {
    httpGetMock.mockResolvedValueOnce(makePiankuTvResponse());

    const client = new MgtvChartClient();
    const items = await client.fetchChart("tv", "pianku:c2:148:a1:a1", 2);

    expect(httpGetMock).toHaveBeenCalledTimes(1);
    const url = new URL(httpGetMock.mock.calls[0][0] as string);
    expect(url.searchParams.get("channelId")).toBe("2");
    expect(url.searchParams.get("kind")).toBe("148");
    expect(url.searchParams.get("sort")).toBe("c2");
    expect(url.searchParams.get("pn")).toBe("2");

    expect(items).toEqual([
      {
        platform: "mgtv",
        nativeId: "919355",
        title: "天命·成凰",
        subtitle: "孙晨竣 · 林柒予 · 王子禾",
        description: "双生姐妹复仇权谋故事",
        mediaType: "tv",
        rank: 21,
        posterUrl: "https://1img.hitv.com/preview/sp_images/poster1.jpg",
        backdropUrl: "https://0img.hitv.com/preview/sp_images/backdrop1.jpg",
        releaseDate: "2026",
        genreTitle: "古装 / 爱情",
      },
      {
        platform: "mgtv",
        nativeId: "749276",
        title: "良陈美锦",
        subtitle: "古装 / 爱情",
        mediaType: "tv",
        rank: 22,
        posterUrl: "https://1img.hitv.com/preview/sp_images/poster2.jpg",
        releaseDate: "2026",
        genreTitle: "古装 / 爱情",
      },
    ]);
  });

  test("fetches dc.bz.mgtv.com hot shelf, filters clips/duplicates, and returns empty on page 2", async () => {
    httpGetMock.mockResolvedValueOnce(makeDynamicTvResponse());

    const client = new MgtvChartClient();
    const page1 = await client.fetchChart("tv", "dc:4:热播剧集", 1);
    expect(page1).toEqual([
      {
        platform: "mgtv",
        nativeId: "912602",
        title: "不夜港",
        subtitle: "落难夫妻丛林挑动爱意",
        mediaType: "tv",
        rank: 1,
        posterUrl: "https://1img.hitv.com/preview/sp_images/buyegang.jpg",
        backdropUrl: "https://1vimg.hitv.com/backdrop.jpg",
      },
    ]);

    const page2 = await client.fetchChart("tv", "dc:4:热播剧集", 2);
    expect(page2).toEqual([]);
    expect(httpGetMock).toHaveBeenCalledTimes(1);
  });

  test("resolves MGTV items via MediaRef into VideoItems", async () => {
    httpGetMock.mockResolvedValueOnce(makePiankuTvResponse());
    httpPostMock.mockResolvedValueOnce({
      statusCode: 200,
      headers: {},
      data: {
        results: [
          {
            ref: { platform: { platform: "PLATFORM_MGTV", nativeId: "919355" } },
            success: {
              items: [
                {
                  document: {
                    media: {
                      id: "m-919355",
                      type: "MEDIA_TYPE_TV",
                      baseline: "tmdb",
                      snapshot: { title: "天命·成凰", type: "MEDIA_TYPE_TV" },
                    },
                    externalIds: [{ namespace: "tmdb", nativeId: "tv:400101" }],
                    variants: [],
                    associations: [],
                  },
                },
              ],
            },
          },
          {
            ref: { platform: { platform: "PLATFORM_MGTV", nativeId: "749276" } },
            error: { code: "NOT_FOUND", message: "not found" },
          },
        ],
      },
    });
    tmdbGetMock
      .mockResolvedValueOnce({
        id: 400101,
        name: "天命·成凰",
        first_air_date: "2026-10-29",
        vote_average: 8.0,
        poster_path: "/tianming.jpg",
      })
      .mockResolvedValueOnce({ results: [] });

    const items = await fetchMgtvChartVideoItems(
      { channel: "tv", chart: "pianku:c2:a1:a1:a1", page: 1 },
      parseGlobalConfig({ language: "zh-CN", "global.mediaRef.apiKey": "test-key" }),
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 400101,
      type: "tmdb",
      mediaType: "tv",
      title: "天命·成凰",
    });
  });
});
