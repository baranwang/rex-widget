import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../../index";
import { parseGlobalConfig } from "../../libs/config";
import { initializeFetchAdapter } from "../../libs/fetch";
import {
  BILIBILI_CHANNEL_OPTIONS,
  BilibiliChartClient,
  fetchBilibiliChartVideoItems,
  getBilibiliChartOptions,
  parseBilibiliRating,
  parseBilibiliReleaseDate,
  resolveBilibiliChart,
} from "./index";

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };
const httpGetMock = rs.fn();
const httpPostMock = rs.fn();
let tmdbGetMock: ReturnType<typeof rs.spyOn>;

const makeRankResponse = (count = 22) => ({
  statusCode: 200,
  headers: {},
  data: {
    code: 0,
    message: "success",
    data: {
      list: Array.from({ length: count }, (_, idx) => ({
        season_id: 300000 + idx,
        title: idx === 0 ? "欢迎来龙餐馆" : `片单作品 ${idx + 1}`,
        cover: `http://i0.hdslb.com/bfs/bangumi/image/poster_${idx}.png`,
        ss_horizontal_cover: `//i0.hdslb.com/bfs/bangumi/image/backdrop_${idx}.png`,
        desc: "5.7万弹幕",
        badge: "大会员",
        rating: idx === 0 ? "9.8分" : "9.1分",
        rank: idx + 1,
        icon_font: { text: idx === 0 ? "1325.1万" : "500万" },
        new_ep: {
          index_show: idx === 0 ? "2026-08-11上映" : `更新至第${idx + 1}话`,
        },
      })),
    },
  },
});

const makeIndexResponse = () => ({
  statusCode: 200,
  headers: {},
  data: {
    code: 0,
    message: "success",
    data: {
      has_next: 1,
      num: 2,
      size: 20,
      total: 930,
      list: [
        {
          season_id: 28747,
          title: "凡人修仙传",
          subTitle: "看机智的凡人小子韩立如何稳健发展",
          cover: "http://i0.hdslb.com/bfs/bangumi/image/fanren.png",
          badge: "出品",
          index_show: "更新至第203话",
          order: "1820万追番",
          score: "9.7",
          first_ep: {
            cover: "http://i0.hdslb.com/bfs/archive/fanren_ep1.png",
          },
        },
      ],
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

describe("Bilibili PGC charts", () => {
  test("exposes 6 PGC channels and parses ratings & release dates", () => {
    expect(BILIBILI_CHANNEL_OPTIONS.map((item) => item.value)).toEqual([
      "bangumi",
      "guochuang",
      "movie",
      "tv",
      "doco",
      "variety",
    ]);
    expect(getBilibiliChartOptions("bangumi").some((opt) => opt.value === "rank:3")).toBe(true);
    expect(getBilibiliChartOptions("movie").some((opt) => opt.value === "index:6")).toBe(true);
    expect(resolveBilibiliChart("variety", "index:6").value).toBe("rank:3");

    expect(parseBilibiliRating("9.8分")).toBe(9.8);
    expect(parseBilibiliRating("9.6")).toBe(9.6);
    expect(parseBilibiliRating("")).toBeUndefined();

    expect(parseBilibiliReleaseDate("2026-08-11上映")).toBe("2026-08-11");
    expect(parseBilibiliReleaseDate("2022年6月30日上映")).toBe("2022-06-30");
    expect(parseBilibiliReleaseDate("全48话")).toBeUndefined();
  });

  test("slices 100-item PGC rank list by 20/page with ss-prefixed nativeId", async () => {
    httpGetMock.mockResolvedValueOnce(makeRankResponse(22));

    const client = new BilibiliChartClient();
    const page1 = await client.fetchChart("movie", "rank:3", 1);
    expect(page1).toHaveLength(20);
    expect(page1[0]).toEqual({
      platform: "bilibili",
      nativeId: "ss300000",
      title: "欢迎来龙餐馆",
      subtitle: "9.8分 · 1325.1万播放",
      mediaType: "movie",
      rank: 1,
      posterUrl: "https://i0.hdslb.com/bfs/bangumi/image/poster_0.png",
      backdropUrl: "https://i0.hdslb.com/bfs/bangumi/image/backdrop_0.png",
      releaseDate: "2026-08-11",
      rating: 9.8,
    });

    // Page 2 hits storage cache from page 1 and returns remaining 2 items
    const page2 = await client.fetchChart("movie", "rank:3", 2);
    expect(httpGetMock).toHaveBeenCalledTimes(1);
    expect(page2).toHaveLength(2);
    expect(page2[0]).toMatchObject({ nativeId: "ss300020", rank: 21 });

    // Page 3 beyond total returns empty
    const page3 = await client.fetchChart("movie", "rank:3", 3);
    expect(page3).toEqual([]);
  });

  test("fetches paginated PGC season index chart", async () => {
    httpGetMock.mockResolvedValueOnce(makeIndexResponse());

    const client = new BilibiliChartClient();
    const items = await client.fetchChart("guochuang", "index:3", 2);

    expect(httpGetMock).toHaveBeenCalledTimes(1);
    const url = new URL(httpGetMock.mock.calls[0][0] as string);
    expect(url.searchParams.get("season_type")).toBe("4");
    expect(url.searchParams.get("order")).toBe("3");
    expect(url.searchParams.get("page")).toBe("2");

    expect(items).toEqual([
      {
        platform: "bilibili",
        nativeId: "ss28747",
        title: "凡人修仙传",
        subtitle: "看机智的凡人小子韩立如何稳健发展",
        description: "看机智的凡人小子韩立如何稳健发展",
        mediaType: "tv",
        rank: 21,
        posterUrl: "https://i0.hdslb.com/bfs/bangumi/image/fanren.png",
        backdropUrl: "https://i0.hdslb.com/bfs/archive/fanren_ep1.png",
        rating: 9.7,
      },
    ]);
  });

  test("resolves Bilibili ss-prefixed items via MediaRef into VideoItems", async () => {
    httpGetMock.mockResolvedValueOnce(makeIndexResponse());
    httpPostMock.mockResolvedValueOnce({
      statusCode: 200,
      headers: {},
      data: {
        results: [
          {
            ref: { platform: { platform: "PLATFORM_BILIBILI", nativeId: "ss28747" } },
            success: {
              items: [
                {
                  document: {
                    media: {
                      id: "m-ss28747",
                      type: "MEDIA_TYPE_TV",
                      baseline: "tmdb",
                      snapshot: { title: "凡人修仙传", type: "MEDIA_TYPE_TV" },
                    },
                    externalIds: [{ namespace: "tmdb", nativeId: "tv:500101" }],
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
    tmdbGetMock.mockResolvedValueOnce({
      id: 500101,
      name: "凡人修仙传",
      first_air_date: "2020-07-25",
      vote_average: 8.6,
      poster_path: "/fanren.jpg",
    });

    const items = await fetchBilibiliChartVideoItems(
      { channel: "guochuang", chart: "index:3", page: 1 },
      parseGlobalConfig({ language: "zh-CN", "global.mediaRef.apiKey": "test-key" }),
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 500101,
      type: "tmdb",
      mediaType: "tv",
      title: "凡人修仙传",
    });
  });
});
