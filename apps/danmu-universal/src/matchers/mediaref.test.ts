import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../index";
import { initializeFetchAdapter } from "../libs/fetch";
import { storage, TTL_7_DAYS } from "../libs/storage";
import { scraper } from "../scrapers";
import { DoubanMatcher } from "./douban";
import { getMediaRefEpisodeParams, leadTaskId, reportMediaRefLeads } from "./mediaref";

type Seg = {
  season: number;
  episodeStart: number;
  episodeEnd?: number;
  targetEpisodeStart: number;
  needsReview?: boolean;
};
type Assoc = { namespace: string; nativeId: string; segments?: Seg[]; status?: string };

/** Connect JSON GetMediaResponse，baseline 为 tmdb。 */
const mediaRefResponse = (type: "tv" | "movie", associations: Assoc[]) => {
  const namespaces = [...new Set(associations.map((a) => a.namespace))];
  return {
    data: {
      document: {
        media: {
          id: "m1",
          type: type === "tv" ? "MEDIA_TYPE_TV" : "MEDIA_TYPE_MOVIE",
          baseline: "tmdb",
          snapshot: { title: "测试", type: type === "tv" ? "MEDIA_TYPE_TV" : "MEDIA_TYPE_MOVIE" },
        },
        variants: namespaces.map((ns) => ({ id: `v-${ns}`, namespace: ns, label: "默认", isDefault: true })),
        associations: associations.map((a, i) => ({
          id: `a${i}`,
          namespace: a.namespace,
          nativeId: a.nativeId,
          variantId: `v-${a.namespace}`,
          status: a.status ?? "ASSOCIATION_STATUS_CONFIRMED",
          segments: (a.segments ?? []).map((s) => ({ ...s, baseline: "tmdb" })),
        })),
      },
    },
    statusCode: 200,
    headers: {},
  };
};

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };

/** Fetch 在导入时已绑定 Widget.http，所以直接换掉适配器的 post。 */
const mockPost = () => {
  const post = rs.fn();
  initializeFetchAdapter({ ...realAdapter, post });
  return post;
};

beforeEach(() => {
  Widget.storage.clear();
});

afterEach(() => {
  rs.restoreAllMocks();
  initializeFetchAdapter(realAdapter);
});

describe("getMediaRefEpisodeParams", () => {
  test("单季直映，请求带 key、超时和平台分组", async () => {
    const post = mockPost().mockResolvedValueOnce(
      mediaRefResponse("tv", [
        {
          namespace: "tencent",
          nativeId: "mzc00200mp8vo9b",
          segments: [{ season: 1, episodeStart: 1, targetEpisodeStart: 1 }],
        },
      ]) as never,
    );

    const result = await getMediaRefEpisodeParams({ apiKey: "k", type: "tv", tmdbId: 100, season: 1, episode: 5 });

    expect(result).toEqual([{ provider: "tencent", idString: "cid=mzc00200mp8vo9b", episodeNumber: 5 }]);
    const [url, body, options] = post.mock.calls[0] as unknown as [
      string,
      unknown,
      { headers: Record<string, string>; timeout: number },
    ];
    expect(url).toBe("https://api.mediaref.org/mediaref.v1.MediaService/GetMedia");
    expect(body).toEqual({
      ref: { tmdb: { type: "MEDIA_TYPE_TV", id: 100 } },
      season: 1,
      namespaceGroup: "NAMESPACE_GROUP_PLATFORM",
    });
    expect(options.headers["X-API-Key"]).toBe("k");
    expect(options.timeout).toBe(3);
  });

  test("一个合集横跨两季：S2E3 按 segments 换算成合集第 15 集", async () => {
    mockPost().mockResolvedValueOnce(
      mediaRefResponse("tv", [
        {
          namespace: "bilibili",
          nativeId: "ss28770",
          segments: [
            { season: 1, episodeStart: 1, episodeEnd: 12, targetEpisodeStart: 1 },
            { season: 2, episodeStart: 1, episodeEnd: 12, targetEpisodeStart: 13 },
          ],
        },
      ]) as never,
    );

    const result = await getMediaRefEpisodeParams({ apiKey: "k", type: "tv", tmdbId: 101, season: 2, episode: 3 });

    expect(result).toEqual([{ provider: "bilibili", idString: "seasonId=28770", episodeNumber: 15 }]);
  });

  test("一季拆成两个合集：后半段落到第二个合集", async () => {
    mockPost().mockResolvedValueOnce(
      mediaRefResponse("tv", [
        {
          namespace: "iqiyi",
          nativeId: "5328486914190101",
          segments: [{ season: 1, episodeStart: 1, episodeEnd: 12, targetEpisodeStart: 1 }],
        },
        {
          namespace: "iqiyi",
          nativeId: "5328486914190201",
          segments: [{ season: 1, episodeStart: 13, targetEpisodeStart: 1 }],
        },
      ]) as never,
    );

    const result = await getMediaRefEpisodeParams({ apiKey: "k", type: "tv", tmdbId: 102, season: 1, episode: 15 });

    expect(result).toEqual([{ provider: "iqiyi", idString: "entityId=5328486914190201", episodeNumber: 3 }]);
  });

  test("电影整部关联：不带集号", async () => {
    mockPost().mockResolvedValueOnce(
      mediaRefResponse("movie", [
        { namespace: "youku", nativeId: "cc001f06962411de83b1" },
        { namespace: "mgtv", nativeId: "510924" },
      ]) as never,
    );

    const result = await getMediaRefEpisodeParams({ apiKey: "k", type: "movie", tmdbId: 103 });

    expect(result).toEqual([
      { provider: "youku", idString: "showId=cc001f06962411de83b1" },
      { provider: "mgtv", idString: "dramaId=510924" },
    ]);
  });

  test("需审核、未确认、集号越界都不算", async () => {
    mockPost().mockResolvedValueOnce(
      mediaRefResponse("tv", [
        {
          namespace: "tencent",
          nativeId: "mzc00200mp8vo9b",
          segments: [{ season: 1, episodeStart: 1, targetEpisodeStart: 1, needsReview: true }],
        },
        {
          namespace: "youku",
          nativeId: "cc001f06962411de83b1",
          status: "ASSOCIATION_STATUS_SEED_UNCONFIRMED",
          segments: [{ season: 1, episodeStart: 1, targetEpisodeStart: 1 }],
        },
        {
          namespace: "mgtv",
          nativeId: "510924",
          segments: [{ season: 1, episodeStart: 1, episodeEnd: 3, targetEpisodeStart: 1 }],
        },
      ]) as never,
    );

    expect(await getMediaRefEpisodeParams({ apiKey: "k", type: "tv", tmdbId: 104, season: 1, episode: 5 })).toEqual([]);
  });

  test("成功响应会缓存", async () => {
    const post = mockPost().mockResolvedValue(
      mediaRefResponse("tv", [
        { namespace: "mgtv", nativeId: "510924", segments: [{ season: 1, episodeStart: 1, targetEpisodeStart: 1 }] },
      ]) as never,
    );
    const params = { apiKey: "k", type: "tv" as const, tmdbId: 105, season: 1, episode: 2 };

    await getMediaRefEpisodeParams(params);
    expect(await getMediaRefEpisodeParams(params)).toEqual([
      { provider: "mgtv", idString: "dramaId=510924", episodeNumber: 2 },
    ]);
    expect(post).toHaveBeenCalledOnce();
  });

  test("报错或超时返回空数组，且不缓存", async () => {
    const post = mockPost()
      .mockRejectedValueOnce(new Error("HTTP 500"))
      .mockRejectedValueOnce(new Error("The operation was aborted"));
    const params = { apiKey: "k", type: "tv" as const, tmdbId: 106, season: 1, episode: 1 };

    expect(await getMediaRefEpisodeParams(params)).toEqual([]);
    expect(await getMediaRefEpisodeParams(params)).toEqual([]);
    expect(post).toHaveBeenCalledTimes(2);
  });

  test("没有 key 不发请求", async () => {
    const post = mockPost();
    expect(await getMediaRefEpisodeParams({ apiKey: "", type: "tv", tmdbId: 107, season: 1, episode: 1 })).toEqual([]);
    expect(post).not.toHaveBeenCalled();
  });
});

const CREATE_CR_URL = "https://api.mediaref.org/mediaref.v1.ChangeRequestService/CreateChangeRequest";
const okCr = { data: { changeRequest: { id: "cr" } }, statusCode: 200, headers: {} };

describe("searchDanmu 接入 MediaRef", () => {
  const tencentEpisode = {
    provider: "tencent",
    episodeId: "tencent:cid=mzc00200mp8vo9b&vid=v15",
    episodeTitle: "第15集",
    episodeNumber: 15,
  };

  const iqiyiEpisode = {
    provider: "iqiyi",
    episodeId: "iqiyi:entityId=5328486914190101&episodeId=3",
    episodeTitle: "第3集",
    episodeNumber: 3,
  };
  const hitTencent = () =>
    mockPost()
      .mockResolvedValueOnce(
        mediaRefResponse("tv", [
          {
            namespace: "tencent",
            nativeId: "mzc00200mp8vo9b",
            segments: [{ season: 2, episodeStart: 1, targetEpisodeStart: 13 }],
          },
        ]) as never,
      )
      .mockResolvedValue(okCr as never);
  const searchS2E3 = (tmdbId: string, fuzzyMatch = "always") =>
    searchDanmu({
      type: "tv",
      tmdbId,
      season: "2",
      episode: "3",
      fuzzyMatch,
      "global.mediaRef.apiKey": "user-key",
    } as SearchDanmuParams);

  test("MediaRef 命中后只补豆瓣经 TMDB 精确对上、MediaRef 没有的平台，不用按名字搜到的和模糊搜索", async () => {
    hitTencent();
    const tencent = { provider: "tencent", idString: "cid=mzc00200mp8vo9b" };
    const iqiyi = { provider: "iqiyi", idString: "entityId=5328486914190101" };
    const byName = { provider: "bilibili", idString: "seasonId=28770" };
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000010", "35000011"],
      videoPlatformInfo: [tencent, iqiyi, byName],
      tmdbMatch: { doubanId: "35000010", videoPlatformInfo: [tencent, iqiyi] },
      matches: [
        { doubanId: "35000010", videoPlatformInfo: [tencent, iqiyi] },
        { doubanId: "35000011", videoPlatformInfo: [byName] },
      ],
    });
    const fuzzy = rs.spyOn(scraper, "getEpisodeParams");
    const getEpisodes = rs
      .spyOn(scraper, "getEpisodes")
      .mockResolvedValueOnce([tencentEpisode])
      .mockResolvedValueOnce([iqiyiEpisode]);

    const result = await searchS2E3("200");

    expect(getEpisodes.mock.calls).toEqual([
      [{ provider: "tencent", idString: "cid=mzc00200mp8vo9b", episodeNumber: 15 }],
      [{ ...iqiyi, episodeNumber: 3 }],
    ]);
    expect(fuzzy).not.toHaveBeenCalled();
    expect(result?.animes).toEqual([
      { animeId: tencentEpisode.episodeId, animeTitle: "[腾讯视频] 第15集" },
      { animeId: iqiyiEpisode.episodeId, animeTitle: "[爱奇艺] 第3集" },
    ]);
  });

  test("MediaRef 命中后豆瓣出错，仍返回 MediaRef 的结果", async () => {
    hitTencent();
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockRejectedValueOnce(new Error("HTTP 503"));
    rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([tencentEpisode]).mockResolvedValue([]);

    const result = await searchS2E3("205", "never");

    expect(result?.animes).toEqual([{ animeId: tencentEpisode.episodeId, animeTitle: "[腾讯视频] 第15集" }]);
  });

  test("MediaRef 命中、豆瓣没有经 TMDB 精确对上的条目时只返回 MediaRef 的结果", async () => {
    hitTencent();
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000012"],
      videoPlatformInfo: [{ provider: "bilibili", idString: "seasonId=28770" }],
      matches: [{ doubanId: "35000012", videoPlatformInfo: [{ provider: "bilibili", idString: "seasonId=28770" }] }],
    });
    const fuzzy = rs.spyOn(scraper, "getEpisodeParams");
    const getEpisodes = rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([tencentEpisode]).mockResolvedValue([]);

    const result = await searchS2E3("204", "auto");

    expect(getEpisodes.mock.calls[0]).toEqual([
      { provider: "tencent", idString: "cid=mzc00200mp8vo9b", episodeNumber: 15 },
    ]);
    expect(getEpisodes.mock.calls.flat().some((call) => call?.provider === "bilibili")).toBe(false);
    expect(fuzzy).not.toHaveBeenCalled();
    expect(result?.animes).toEqual([{ animeId: tencentEpisode.episodeId, animeTitle: "[腾讯视频] 第15集" }]);
  });

  test.each([
    ["未映射", () => mockPost().mockResolvedValueOnce(mediaRefResponse("tv", []) as never)],
    ["报错", () => mockPost().mockRejectedValueOnce(new Error("HTTP 503"))],
  ])("MediaRef %s时退回豆瓣", async (_, arrange) => {
    arrange();
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: [],
      videoPlatformInfo: [{ provider: "tencent", idString: "cid=mzc00200mp8vo9b" }],
    });
    const getEpisodes = rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([tencentEpisode]);

    const result = await searchDanmu({
      type: "tv",
      tmdbId: "201",
      season: "1",
      episode: "15",
      fuzzyMatch: "never",
      "global.mediaRef.apiKey": "user-key",
    } as SearchDanmuParams);

    expect(getEpisodes).toHaveBeenCalledWith({
      provider: "tencent",
      idString: "cid=mzc00200mp8vo9b",
      episodeNumber: 15,
    });
    expect(result?.animes).toHaveLength(1);
  });
});

const leadBodies = (post: ReturnType<typeof mockPost>) =>
  post.mock.calls.filter(([url]) => url === CREATE_CR_URL).map(([, body]) => body);

describe("leadTaskId", () => {
  test("同一条线索同一周固定、换周就变，格式是 UUID", () => {
    const week = 7 * 24 * 60 * 60 * 1000;
    const monday = 2900 * week;
    const id = leadTaskId("tv:300:2:tencent:mzc00200mp8vo9b", monday);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(leadTaskId("tv:300:2:tencent:mzc00200mp8vo9b", monday + week - 1)).toBe(id);
    expect(leadTaskId("tv:300:2:tencent:mzc00200mp8vo9b", monday + week)).not.toBe(id);
    expect(leadTaskId("tv:300:2:douban:35000000", monday)).not.toBe(id);
  });
});

describe("reportMediaRefLeads", () => {
  const base = {
    apiKey: "k",
    type: "tv" as const,
    tmdbId: 300,
    season: 2,
    episode: 3,
    doubanId: "35000000",
    platforms: [
      { provider: "tencent", idString: "cid=mzc00200mp8vo9b" },
      { provider: "bilibili", idString: "seasonId=28770" },
      { provider: "iqiyi", idString: "entityId=5328486914190101" },
    ],
    episodes: [
      { provider: "tencent", episodeId: "tencent:cid=mzc00200mp8vo9b&vid=v3", episodeNumber: 3 },
      { provider: "bilibili", episodeId: "bilibili:seasonId=28770&aid=1&cid=2", episodeNumber: 3 },
    ],
    skipProviders: ["bilibili"],
  };

  test("豆瓣条目和拉到分集的平台合集一起提交，跳过没拉到的和 MediaRef 已有的；不再额外请求 TMDB 和整个合集", async () => {
    const post = mockPost().mockResolvedValue(okCr as never);
    const tmdb = rs.spyOn(Widget.tmdb, "get");
    const listing = rs.spyOn(scraper, "getEpisodes");

    await reportMediaRefLeads(base);

    expect(tmdb).not.toHaveBeenCalled();
    expect(listing).not.toHaveBeenCalled();
    const target = { tmdb: { type: "MEDIA_TYPE_TV", id: 300 } };
    const segments = [{ wholeSeason: { season: 2, baseline: "tmdb" } }];
    expect(leadBodies(post)).toEqual([
      { target, namespace: "douban", nativeId: "35000000", segments, taskId: leadTaskId("tv:300:2:douban:35000000") },
      {
        target,
        namespace: "tencent",
        nativeId: "mzc00200mp8vo9b",
        variantDescription: "原声",
        setDefaultVariant: true,
        segments,
        taskId: leadTaskId("tv:300:2:tencent:mzc00200mp8vo9b"),
      },
    ]);
    const [, , options] = post.mock.calls[0] as unknown as [string, unknown, { headers: Record<string, string> }];
    expect(options.headers["X-API-Key"]).toBe("k");
  });

  test("平台集号和 TMDB 集号不一致（合集跨季或有偏移）时不报", async () => {
    const post = mockPost().mockResolvedValue(okCr as never);

    await reportMediaRefLeads({
      ...base,
      tmdbId: 305,
      episodes: [{ provider: "tencent", episodeId: "tencent:cid=mzc00200mp8vo9b&vid=v15", episodeNumber: 15 }],
    });

    expect(post).not.toHaveBeenCalled();
  });

  test("成功的不再提交；失败的（限额等）2 小时内也不重试", async () => {
    const post = mockPost()
      .mockRejectedValueOnce(new Error("HTTP 429"))
      .mockResolvedValue(okCr as never);
    const params = { ...base, tmdbId: 301 };

    await reportMediaRefLeads(params);
    await reportMediaRefLeads(params);

    expect(leadBodies(post)).toHaveLength(2);
  });

  test("读豆瓣去重记录报错时不覆盖原记录，腾讯仍上报，下次只补报豆瓣", async () => {
    const post = mockPost().mockResolvedValue(okCr as never);
    rs.spyOn(storage, "getJson").mockRejectedValueOnce(new Error("上报缓存读取失败"));
    const writes = rs.spyOn(storage, "setJson");

    await reportMediaRefLeads(base);
    expect(writes.mock.calls).toEqual([["mediaref:lead:tv:300:2:tencent:mzc00200mp8vo9b", true, { ttl: TTL_7_DAYS }]]);
    await reportMediaRefLeads(base);
    expect(leadBodies(post).map((body) => (body as { namespace: string }).namespace)).toEqual(["tencent", "douban"]);
  });

  test("上报后去重记录持续写入失败时，直接调用也会等所有线索结束", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(okCr as never)
      .mockImplementationOnce(async () => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return okCr;
      });
    const writes = rs.spyOn(storage, "setJson").mockImplementation(() => {
      throw new Error("上报缓存写入失败");
    });

    await expect(reportMediaRefLeads(base)).resolves.toBeUndefined();
    expect(leadBodies(post)).toHaveLength(2);
    expect(writes.mock.calls).toEqual([
      ["mediaref:lead:tv:300:2:douban:35000000", true, { ttl: TTL_7_DAYS }],
      ["mediaref:lead:tv:300:2:tencent:mzc00200mp8vo9b", true, { ttl: TTL_7_DAYS }],
    ]);
  });

  test("请求没完成（被中断）时不记为已上报，下次会再报", async () => {
    const post = mockPost()
      .mockReturnValueOnce(new Promise(() => {}) as never)
      .mockResolvedValue(okCr as never);
    const params = { ...base, tmdbId: 309, platforms: [base.platforms[0]], skipProviders: [] };

    void reportMediaRefLeads(params);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await reportMediaRefLeads(params);

    expect(leadBodies(post).filter((body) => (body as { namespace: string }).namespace === "douban")).toHaveLength(2);
  });

  test("没有拉到分集的平台时什么都不提交（也不提交豆瓣）", async () => {
    const post = mockPost();
    await reportMediaRefLeads({ ...base, tmdbId: 302, episodes: [] });
    expect(post).not.toHaveBeenCalled();
  });

  test("电影不带 segments，也不用核对集数", async () => {
    const post = mockPost().mockResolvedValue(okCr as never);
    await reportMediaRefLeads({ ...base, type: "movie", tmdbId: 303, season: null, skipProviders: [] });
    expect(leadBodies(post).every((body) => (body as { segments: unknown[] }).segments.length === 0)).toBe(true);
    expect(leadBodies(post)).toHaveLength(3);
  });
});

describe("searchDanmu 上报线索", () => {
  const flush = async () => {
    for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  };

  test("MediaRef 未映射、豆瓣经 TMDB 命中并拉到分集时上报", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(mediaRefResponse("tv", []) as never)
      .mockResolvedValue(okCr as never);
    const platform = { provider: "tencent", idString: "cid=mzc00200mp8vo9b" };
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000001"],
      videoPlatformInfo: [platform],
      tmdbMatch: { doubanId: "35000001", videoPlatformInfo: [platform] },
    });
    rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([
      { provider: "tencent", episodeId: "tencent:cid=mzc00200mp8vo9b&vid=v3", episodeTitle: "第3集", episodeNumber: 3 },
    ]);

    await searchDanmu({
      type: "tv",
      tmdbId: "310",
      season: "1",
      episode: "3",
      fuzzyMatch: "never",
      "global.mediaRef.apiKey": "user-key",
    } as SearchDanmuParams);

    // searchDanmu 返回前就已经上报完，不靠返回后的异步任务。
    expect(leadBodies(post).map((body) => (body as { namespace: string }).namespace)).toEqual(["douban", "tencent"]);
  });

  const searchTv = (tmdbId: string) =>
    searchDanmu({
      type: "tv",
      tmdbId,
      season: "2",
      episode: "3",
      fuzzyMatch: "never",
      "global.mediaRef.apiKey": "user-key",
    } as SearchDanmuParams);
  const ep3 = (provider: string, idString: string) => ({
    provider,
    episodeId: `${provider}:${idString}&vid=v3`,
    episodeTitle: "第3集",
    episodeNumber: 3,
  });

  test("多季剧：豆瓣只能按名字搜到，但只有一个条目拉到这一集时上报这个条目", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(mediaRefResponse("tv", []) as never)
      .mockResolvedValue(okCr as never);
    const right = { provider: "tencent", idString: "cid=mzc00200mp8vo9b" };
    const wrong = { provider: "iqiyi", idString: "entityId=5328486914190101" };
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000002", "35000003"],
      videoPlatformInfo: [right, wrong],
      matches: [
        { doubanId: "35000002", videoPlatformInfo: [right] },
        { doubanId: "35000003", videoPlatformInfo: [wrong] },
      ],
    });
    rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([ep3("tencent", right.idString)]);

    await searchTv("311");

    expect(
      leadBodies(post).map((body) => [
        (body as { namespace: string }).namespace,
        (body as { nativeId: string }).nativeId,
      ]),
    ).toEqual([
      ["douban", "35000002"],
      ["tencent", "mzc00200mp8vo9b"],
    ]);
  });

  test("按名字搜到的多个豆瓣条目都拉到了这一集（有歧义）时不上报", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(mediaRefResponse("tv", []) as never)
      .mockResolvedValue(okCr as never);
    const a = { provider: "tencent", idString: "cid=mzc00200mp8vo9b" };
    const b = { provider: "bilibili", idString: "seasonId=28770" };
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000004", "35000005"],
      videoPlatformInfo: [a, b],
      matches: [
        { doubanId: "35000004", videoPlatformInfo: [a] },
        { doubanId: "35000005", videoPlatformInfo: [b] },
      ],
    });
    rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([ep3("tencent", a.idString), ep3("bilibili", b.idString)]);

    await searchTv("312");
    await flush();

    expect(leadBodies(post)).toEqual([]);
  });

  test("Rex 没有 setTimeout 且上报缓存写入失败时 searchDanmu 仍返回完整的分集结果", async () => {
    const post = mockPost()
      .mockResolvedValueOnce(mediaRefResponse("tv", []) as never)
      .mockResolvedValue(okCr as never);
    const platform = { provider: "tencent", idString: "cid=mzc00200mp8vo9b" };
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: ["35000006"],
      videoPlatformInfo: [platform],
      tmdbMatch: { doubanId: "35000006", videoPlatformInfo: [platform] },
    });
    rs.spyOn(scraper, "getEpisodes").mockResolvedValueOnce([ep3("tencent", platform.idString)]);
    const setJson = storage.setJson.bind(storage);
    const writes = rs.spyOn(storage, "setJson").mockImplementation((key, value, options) => {
      if (key.startsWith("mediaref:lead:")) throw new Error("上报缓存写入失败");
      setJson(key, value, options);
    });

    const realSetTimeout = globalThis.setTimeout;
    (globalThis as { setTimeout?: unknown }).setTimeout = undefined;
    let result: Awaited<ReturnType<typeof searchDanmu>>;
    try {
      result = await searchTv("313");
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }

    expect(result).toEqual({
      animes: [{ animeId: "tencent:cid=mzc00200mp8vo9b&vid=v3", animeTitle: "[腾讯视频] 第3集" }],
    });
    expect(leadBodies(post)).toHaveLength(2);
    expect(writes.mock.calls.filter(([key]) => key.startsWith("mediaref:lead:"))).toHaveLength(2);
  });
});

describe("日志不泄露 API key", () => {
  test("请求日志、报错日志和 searchDanmu 参数日志都遮掉 key", async () => {
    const secret = "mref_secret_should_not_leak";
    const logged: unknown[] = [];
    for (const level of ["log", "debug", "error", "info"] as const) {
      rs.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logged.push(...args);
      });
    }
    mockPost().mockResolvedValueOnce({ data: {}, statusCode: 401, headers: {} } as never);
    rs.spyOn(DoubanMatcher.prototype, "getEpisodeParams").mockResolvedValueOnce({
      doubanIds: [],
      videoPlatformInfo: [],
    });
    rs.spyOn(scraper, "getEpisodes").mockResolvedValue([]);

    await searchDanmu({
      type: "tv",
      tmdbId: "320",
      season: "1",
      episode: "1",
      fuzzyMatch: "never",
      "global.mediaRef.apiKey": secret,
    } as SearchDanmuParams);

    expect(logged.length).toBeGreaterThan(0);
    expect(JSON.stringify(logged)).not.toContain(secret);
  });
});
