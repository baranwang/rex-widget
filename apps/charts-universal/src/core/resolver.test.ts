import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../index";
import { initializeFetchAdapter } from "../libs/fetch";
import { storage, TTL_2_HOURS, TTL_7_DAYS } from "../libs/storage";
import { loadStoredFallbackDetail, resolveChartItems } from "./resolver";
import { buildTitleQueries } from "./tmdb";
import type { RawChartItem } from "./types";

const CREATE_CR_URL = "https://api.mediaref.org/mediaref.v1.ChangeRequestService/CreateChangeRequest";
const BATCH_GET_URL = "https://api.mediaref.org/mediaref.v1.MediaService/BatchGetMedia";
const okCr = { data: { changeRequest: { id: "cr-1" } }, statusCode: 200, headers: {} };

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };

const mockPost = () => {
  const post = rs.fn();
  initializeFetchAdapter({ ...realAdapter, post });
  return post;
};

const leadBodies = (post: ReturnType<typeof mockPost>) =>
  post.mock.calls.filter(([url]) => url === CREATE_CR_URL).map(([, body]) => body);

const batchMediaRefResponse = (
  entries: Array<
    | { nativeId: string; type: "tv" | "movie"; tmdbId: string; platform?: string }
    | { nativeId: string; notFound: true; platform?: string }
  >,
) => ({
  data: {
    results: entries.map((entry) => {
      const platform = entry.platform ?? "PLATFORM_TENCENT";
      const ref = { platform: { platform, nativeId: entry.nativeId } };
      if ("notFound" in entry) {
        return { ref, error: { code: "NOT_FOUND", message: "not found" } };
      }
      const protoType = entry.type === "movie" ? "MEDIA_TYPE_MOVIE" : "MEDIA_TYPE_TV";
      return {
        ref,
        success: {
          items: [
            {
              document: {
                media: {
                  id: `m-${entry.nativeId}`,
                  type: protoType,
                  baseline: "tmdb",
                  snapshot: { title: "测试", type: protoType },
                },
                externalIds: [{ namespace: "tmdb", nativeId: entry.tmdbId }],
                variants: [],
                associations: [],
              },
            },
          ],
        },
      };
    }),
  },
  statusCode: 200,
  headers: {},
});

beforeEach(() => {
  Widget.storage.clear();
});

afterEach(() => {
  rs.restoreAllMocks();
  initializeFetchAdapter(realAdapter);
});

describe("buildTitleQueries", () => {
  test("清理平台角标与季数后缀，生成由精确到宽泛的查询词并推断季号", () => {
    expect(buildTitleQueries("地球脉动 第3季[普通话版]").map((v) => [v.query, v.inferredSeason])).toEqual([
      ["地球脉动 第3季", 3],
      ["地球脉动", 3],
    ]);
    expect(buildTitleQueries("现在就出发 第4季").map((v) => [v.query, v.inferredSeason])).toEqual([
      ["现在就出发 第4季", 4],
      ["现在就出发", 4],
    ]);
    expect(buildTitleQueries("奔跑吧·大湾区篇").map((v) => [v.query, v.inferredSeason])).toEqual([
      ["奔跑吧·大湾区篇", null],
      ["奔跑吧", null],
    ]);
    expect(buildTitleQueries("爱情公寓3").map((v) => [v.query, v.inferredSeason])).toEqual([
      ["爱情公寓3", 1],
      ["爱情公寓", 3],
    ]);
    expect(buildTitleQueries("斗破苍穹年番").map((v) => [v.query, v.inferredSeason])).toEqual([
      ["斗破苍穹年番", null],
      ["斗破苍穹", null],
    ]);
  });
});

describe("resolveChartItems", () => {
  const sampleItems: RawChartItem[] = [
    {
      platform: "tencent",
      nativeId: "cid_tv_1",
      title: "此刻的生活",
      subtitle: "都市生活",
      mediaType: "tv",
      rank: 1,
      backdropUrl: "https://example.com/1.jpg",
    },
    {
      platform: "tencent",
      nativeId: "cid_tv_2",
      title: "现在就出发 第4季",
      subtitle: "出发团旅居",
      mediaType: "tv",
      rank: 2,
      releaseDate: "2026-10-10",
      backdropUrl: "https://example.com/2.jpg",
    },
    {
      platform: "tencent",
      nativeId: "cid_short_3",
      title: "冷门独播微短剧",
      subtitle: "无 TMDB 条目",
      mediaType: "tv",
      rank: 3,
      posterUrl: "https://example.com/3-vt.jpg",
      backdropUrl: "https://example.com/3-hz.jpg",
    },
  ];

  test("优先 MediaRef 批量反查，未命中回退 TMDB 搜索并上报高置信线索，开启跳过时过滤未匹配条目", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(
        batchMediaRefResponse([
          { nativeId: "cid_tv_1", type: "tv", tmdbId: "10001" },
          { nativeId: "cid_tv_2", notFound: true },
          { nativeId: "cid_short_3", notFound: true },
        ]) as never,
      )
      .mockResolvedValue(okCr as never);

    const tmdbGet = rs
      .spyOn(Widget.tmdb, "get")
      .mockImplementation(async (api: string, options?: { params?: Record<string, unknown> }) => {
        if (api === "tv/10001") {
          return {
            id: 10001,
            name: "此刻的生活",
            poster_path: "/p1.jpg",
            backdrop_path: "/b1.jpg",
            first_air_date: "2026-11-01",
            vote_average: 8.2,
            overview: "都市女性群像",
            genres: [{ id: 18, name: "剧情" }],
          };
        }
        if (api === "search/tv" && options?.params?.query === "现在就出发") {
          return {
            results: [
              {
                id: 20002,
                name: "现在就出发",
                original_language: "zh",
                origin_country: ["CN"],
                poster_path: "/p2.jpg",
                backdrop_path: "/b2.jpg",
                first_air_date: "2023-08-13",
                vote_average: 7.9,
                overview: "户外真人秀",
              },
            ],
          };
        }
        return { results: [] };
      });

    const items = await resolveChartItems(sampleItems, {
      language: "zh-CN",
      skipUnmatched: true,
      mediaRefApiKey: "test-key",
    });

    const batchCalls = post.mock.calls.filter(([url]) => url === BATCH_GET_URL);
    expect(batchCalls).toHaveLength(1);
    const [, body, options] = batchCalls[0] as unknown as [
      string,
      { refs: unknown[]; namespaceGroup: string },
      { headers: Record<string, string> },
    ];
    expect(body.namespaceGroup).toBe("NAMESPACE_GROUP_CATALOG");
    expect(body.refs).toHaveLength(3);
    expect(options.headers["X-API-Key"]).toBe("test-key");

    // 未命中 MediaRef 但 TMDB 唯一命中的《现在就出发 第4季》会自动上报第 4 季线索
    expect(leadBodies(post)).toEqual([
      {
        target: { tmdb: { type: "MEDIA_TYPE_TV", id: 20002 } },
        namespace: "tencent",
        nativeId: "cid_tv_2",
        variantDescription: "原声",
        setDefaultVariant: true,
        segments: [{ wholeSeason: { season: 4, baseline: "tmdb" } }],
      },
    ]);

    expect(items).toEqual([
      {
        id: 10001,
        type: "tmdb",
        mediaType: "tv",
        title: "此刻的生活",
        subtitle: "都市生活",
        posterPath: "/p1.jpg",
        backdropPath: "/b1.jpg",
        releaseDate: "2026-11-01",
        rating: 8.2,
        description: "都市女性群像",
        genreTitle: "剧情",
      },
      {
        id: 20002,
        type: "tmdb",
        mediaType: "tv",
        title: "现在就出发",
        subtitle: "出发团旅居",
        posterPath: "/p2.jpg",
        backdropPath: "/b2.jpg",
        releaseDate: "2023-08-13",
        rating: 7.9,
        description: "户外真人秀",
      },
    ]);
    expect(tmdbGet).toHaveBeenCalledWith("tv/10001", { params: { language: "zh-CN" } });
  });

  test("电影线索不带 segments，年番/特别篇等季数不明确条目及同名歧义条目不上报", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(
        batchMediaRefResponse([
          { nativeId: "iqiyi_mov_1", notFound: true, platform: "PLATFORM_IQIYI" },
          { nativeId: "tencent_nf_1", notFound: true, platform: "PLATFORM_TENCENT" },
          { nativeId: "tencent_amb_1", notFound: true, platform: "PLATFORM_TENCENT" },
        ]) as never,
      )
      .mockResolvedValue(okCr as never);

    rs.spyOn(Widget.tmdb, "get").mockImplementation(
      async (api: string, options?: { params?: Record<string, unknown> }) => {
        if (api === "search/movie" && options?.params?.query === "猎虎贰") {
          return { results: [{ id: 88001, title: "猎虎贰", release_date: "2026-08-11", poster_path: "/m1.jpg" }] };
        }
        if (api === "search/tv" && options?.params?.query === "斗破苍穹") {
          return { results: [{ id: 88002, name: "斗破苍穹", first_air_date: "2017-01-07", poster_path: "/a1.jpg" }] };
        }
        if (api === "search/tv" && options?.params?.query === "重名剧") {
          return {
            results: [
              { id: 88003, name: "重名剧", first_air_date: "2020-01-01", poster_path: "/x1.jpg" },
              { id: 88004, name: "重名剧", first_air_date: "2024-01-01", poster_path: "/x2.jpg" },
            ],
          };
        }
        return { results: [] };
      },
    );

    await resolveChartItems(
      [
        { platform: "iqiyi", nativeId: "iqiyi_mov_1", title: "猎虎贰", mediaType: "movie", releaseDate: "2026" },
        { platform: "tencent", nativeId: "tencent_nf_1", title: "斗破苍穹年番", mediaType: "tv" },
        { platform: "tencent", nativeId: "tencent_amb_1", title: "重名剧", mediaType: "tv" },
      ],
      { language: "zh-CN", skipUnmatched: true, mediaRefApiKey: "k" },
    );

    expect(leadBodies(post)).toEqual([
      {
        target: { tmdb: { type: "MEDIA_TYPE_MOVIE", id: 88001 } },
        namespace: "iqiyi",
        nativeId: "iqiyi_mov_1",
        variantDescription: "原声",
        setDefaultVariant: true,
        segments: [],
      },
    ]);
  });

  test("同一条线索已上报后会走本地缓存去重，不再重复发 CreateChangeRequest", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(batchMediaRefResponse([{ nativeId: "mov_dedupe", notFound: true }]) as never)
      .mockResolvedValue(okCr as never);

    rs.spyOn(Widget.tmdb, "get").mockResolvedValue({
      results: [{ id: 99001, title: "哪吒之魔童闹海", release_date: "2025-01-29", poster_path: "/nz.jpg" }],
    });

    const input: RawChartItem[] = [
      { platform: "tencent", nativeId: "mov_dedupe", title: "哪吒之魔童闹海", mediaType: "movie", releaseDate: "2025" },
    ];
    const cfg = { language: "zh-CN", skipUnmatched: true, mediaRefApiKey: "k" };

    await resolveChartItems(input, cfg);
    await resolveChartItems(input, cfg);

    expect(leadBodies(post)).toHaveLength(1);
  });

  test.each([
    [200, TTL_7_DAYS],
    [429, TTL_2_HOURS],
  ])("上报返回 %i 且去重记录写入失败时，榜单仍返回完整的电影条目", async (statusCode, ttl) => {
    const movie = { platform: "tencent", nativeId: "mov_123", title: "模拟电影", mediaType: "movie" } as const;
    const post = mockPost()
      .mockResolvedValueOnce(batchMediaRefResponse([{ nativeId: movie.nativeId, notFound: true }]) as never)
      .mockResolvedValue({ ...okCr, statusCode } as never);
    rs.spyOn(Widget.tmdb, "get").mockResolvedValue({
      results: [{ id: 123, title: movie.title, poster_path: "/test.jpg", release_date: "2025-01-29" }],
    });
    const setJson = storage.setJson.bind(storage);
    const writes = rs.spyOn(storage, "setJson").mockImplementation((key, value, options) => {
      if (key.includes(":lead:")) throw new Error("上报缓存写入失败");
      setJson(key, value, options);
    });

    const config = { language: "zh-CN", skipUnmatched: true, mediaRefApiKey: "k" };
    await expect(resolveChartItems([movie, movie], config)).resolves.toEqual([
      {
        id: 123,
        type: "tmdb",
        mediaType: "movie",
        title: movie.title,
        posterPath: "/test.jpg",
        releaseDate: "2025-01-29",
      },
    ]);
    expect(leadBodies(post)).toHaveLength(1);
    expect(post).toHaveBeenCalledWith(CREATE_CR_URL, expect.anything(), expect.objectContaining({ timeout: 3 }));
    expect(writes.mock.calls.filter(([key]) => key.includes(":lead:"))).toEqual([
      ["charts:mediaref:lead:tencent:mov_123:movie:123:-", true, { ttl }],
    ]);
  });

  test("关闭跳过开关时，未匹配条目保留为 url 卡片并支持 loadDetail", async () => {
    mockPost().mockRejectedValueOnce(new Error("HTTP 503"));
    rs.spyOn(Widget.tmdb, "get").mockResolvedValue({ results: [] });

    const items = await resolveChartItems([sampleItems[2]], {
      language: "zh-CN",
      skipUnmatched: false,
      mediaRefApiKey: "test-key",
    });

    expect(items).toEqual([
      {
        id: "tencent:cid_short_3",
        type: "url",
        link: "tencent:cid_short_3",
        mediaType: "tv",
        title: "冷门独播微短剧",
        subtitle: "无 TMDB 条目",
        posterPath: "https://example.com/3-vt.jpg",
        backdropPath: "https://example.com/3-hz.jpg",
        coverUrl: "https://example.com/3-vt.jpg",
      },
    ]);

    const detail = await loadStoredFallbackDetail("tencent:cid_short_3");
    expect(detail?.title).toBe("冷门独播微短剧");
  });

  test("同页多季条目映射到同一 TMDB ID 时按顺序去重", async () => {
    mockPost().mockResolvedValueOnce(
      batchMediaRefResponse([
        { nativeId: "s4", type: "tv", tmdbId: "20002" },
        { nativeId: "s3", type: "tv", tmdbId: "20002" },
      ]) as never,
    );
    rs.spyOn(Widget.tmdb, "get").mockResolvedValue({
      id: 20002,
      name: "现在就出发",
      poster_path: "/p2.jpg",
    });

    const items = await resolveChartItems(
      [
        { platform: "tencent", nativeId: "s4", title: "现在就出发 第4季", subtitle: "第4季", mediaType: "tv" },
        { platform: "tencent", nativeId: "s3", title: "现在就出发 第3季", subtitle: "第3季", mediaType: "tv" },
      ],
      { language: "zh-CN", skipUnmatched: true, mediaRefApiKey: "k" },
    );

    expect(items).toHaveLength(1);
    expect(items[0].subtitle).toBe("第4季");
  });

  test("MediaRef 命中与未命中都会缓存，避免重复请求", async () => {
    const post = mockPost().mockResolvedValue(
      batchMediaRefResponse([{ nativeId: "cid_cached", type: "movie", tmdbId: "550" }]) as never,
    );
    rs.spyOn(Widget.tmdb, "get").mockResolvedValue({
      id: 550,
      title: "搏击俱乐部",
      poster_path: "/fight.jpg",
    });

    const input: RawChartItem[] = [
      { platform: "tencent", nativeId: "cid_cached", title: "搏击俱乐部", mediaType: "movie" },
    ];
    const cfg = { language: "zh-CN", skipUnmatched: true, mediaRefApiKey: "k" };

    await resolveChartItems(input, cfg);
    const second = await resolveChartItems(input, cfg);

    expect(post).toHaveBeenCalledOnce();
    expect(second[0].id).toBe(550);
  });

  test("loadDetail 遇到非法 link 抛出可读错误", async () => {
    await expect(loadDetail("invalid-link")).rejects.toThrow("无法识别的详情链接");
  });
});
