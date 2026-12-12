import { describe, expect, test } from "@rstest/core";
import { initializeFetchAdapter } from "./runtime";
import { TencentScraper } from "./scrapers/tencent";

const tencentResponse = (items: Array<{ vid: string; title: string; union_title?: string }>) => ({
  data: {
    module_list_datas: [
      {
        module_datas: [
          {
            item_data_lists: {
              item_datas: items.map((item) => ({
                item_params: {
                  ...item,
                  union_title: item.union_title ?? item.title,
                  is_trailer: "0",
                },
              })),
            },
          },
        ],
      },
    ],
  },
});

describe("Tencent variety routing", () => {
  test("keeps ordinary drama routing sequential and requests only the target page", async () => {
    const requests: unknown[] = [];
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<T>(_url: string, body: unknown) {
        requests.push(body);
        return {
          data: tencentResponse([
            { vid: "drama-31", title: "第31集" },
            { vid: "promo-1", title: "主创陪你看第1期" },
            { vid: "promo-2", title: "主创陪你看第2期" },
            { vid: "drama-32", title: "第32集" },
          ]) as T,
          statusCode: 200,
          headers: {},
        };
      },
    });

    const episodes = await new TencentScraper().getEpisodes("cid=ordinary-drama", 31);

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "cid=ordinary-drama&vid=drama-31",
        episodeTitle: "第31集",
        episodeNumber: 31,
        episodePart: "whole",
        episodeEdition: "main",
      }),
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toEqual(
      expect.objectContaining({
        page_params: expect.objectContaining({
          cid: "ordinary-drama",
          page_context: expect.stringContaining("episode_begin=31"),
        }),
      }),
    );
  });

  test("uses the curated variety list and maps S2E8 to 第4期下", async () => {
    const requests: unknown[] = [];
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<T>(_url: string, body: unknown) {
        requests.push(body);
        return {
          data: tencentResponse([
            { vid: "v410293xxkh", title: "第4期上：憋笑分贝挑战" },
            { vid: "n41020iq5oi", title: "第4期下：高空滑翔伞" },
            { vid: "d4102u4vmbv", title: "游戏加更第4期：智力滑铁卢" },
          ]) as T,
          statusCode: 200,
          headers: {},
        };
      },
    });

    const scraper = new TencentScraper();
    const episodes = await scraper.getEpisodes("cid=mzc002005etgzma", 8, {
      episodeName: "第四期下",
    });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "cid=mzc002005etgzma&vid=n41020iq5oi",
        episodeTitle: "第4期下：高空滑翔伞",
        episodeNumber: 8,
        episodePart: "lower",
        episodeEdition: "main",
      }),
    ]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toEqual(
      expect.objectContaining({
        page_params: expect.objectContaining({
          cid: "mzc002005etgzma",
          page_size: "",
          page_context: "",
        }),
      }),
    );
  });

  test("keeps a numbered episode whose subtitle contains 特别加长版", async () => {
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<T>() {
        return {
          data: tencentResponse([
            { vid: "ep1", title: "第01话 塞外镖客 特别加长版", union_title: "塞外镖客 特别加长版_01" },
            { vid: "ep3", title: "第03话 风起云涌", union_title: "风起云涌_03" },
          ]) as T,
          statusCode: 200,
          headers: {},
        };
      },
    });

    const episodes = await new TencentScraper().getEpisodes("cid=mzc00200ab0trmk", 1);

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "cid=mzc00200ab0trmk&vid=ep1",
        episodeTitle: "塞外镖客 特别加长版_01",
        episodeNumber: 1,
        episodeEdition: "main",
      }),
    ]);
  });

  test("keeps a proven exact vid without requiring it to appear in Tencent's incomplete lists", async () => {
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<_T>() {
        throw new Error("Exact vid must not be revalidated against an incomplete list");
      },
    });

    const scraper = new TencentScraper();
    const [episode] = await scraper.getEpisodes("cid=mzc002005etgzma&vid=n41020iq5oi", 8, {
      episodeName: "第四期下",
      airDate: "2026-07-19",
    });

    expect(episode).toEqual(
      expect.objectContaining({
        episodeId: "cid=mzc002005etgzma&vid=n41020iq5oi",
        episodeTitle: "第四期下",
        episodeNumber: 8,
        episodePart: "lower",
        episodeEdition: "main",
        airDate: "2026-07-19",
      }),
    );
  });
});

// 以下夹具裁剪自真实接口返回：毛雪汪 mzc00200xkb43kw（按年分章节）、半熟恋人 mzc00200x8zylq0（正片 57 条分两页）。
type FixtureItem = Record<string, string>;
const pageResponse = (items: FixtureItem[], moduleParams: Record<string, string> = {}) => ({
  data: {
    module_list_datas: [
      {
        module_datas: [
          {
            module_params: { has_next: "false", next_page_context: "", ...moduleParams },
            item_data_lists: { item_datas: items.map((item_params) => ({ item_params })) },
          },
        ],
      },
    ],
  },
});
const ep = (vid: string, title: string, publishDate: string, episodeOnChapter = ""): FixtureItem => ({
  vid,
  title,
  union_title: title,
  is_trailer: "0",
  publish_date: `${publishDate} 00:00:00`,
  episode_on_chapter: episodeOnChapter,
});
const chapter = (title: string, cid = "mzc00200xkb43kw", selected?: string): FixtureItem => ({
  title,
  page_context: `chapter_name=${encodeURIComponent(title)}&cid=${cid}&detail_page_type=1&id_type=1&req_type=0&tab_type=6`,
  page_id: "vsite_episode_list",
  page_type: "detail_operation",
  ...(selected ? { selected } : {}),
});

const pageContextOf = (body: unknown) => (body as { page_params: { page_context: string } }).page_params.page_context;

test("普通剧手选列表会翻页，保留各页的真实集号", async () => {
  const requests: string[] = [];
  initializeFetchAdapter({
    async get<_T>() {
      throw new Error("Unexpected GET request");
    },
    async post<T>(_url: string, body: unknown) {
      const page = pageContextOf(body);
      requests.push(page);
      const data =
        page === "next"
          ? pageResponse([ep("tv31", "第31集", "2026-01-12")])
          : pageResponse([ep("tv1", "第1集", "2026-01-01")], { has_next: "true", next_page_context: "next" });
      return { data: data as T, statusCode: 200, headers: {} };
    },
  });

  const episodes = await new TencentScraper().getEpisodes("cid=ordinary-drama", undefined, { listAll: true });
  expect(episodes.map((item) => item.episodeNumber)).toEqual([1, 31]);
  expect(requests).toEqual([expect.any(String), "next"]);
});

test("手选列表翻页失败仍可选择已取到的剧集", async () => {
  initializeFetchAdapter({
    async get<_T>() {
      throw new Error("Unexpected GET request");
    },
    async post<T>(_url: string, body: unknown) {
      if (pageContextOf(body) === "next") throw new Error("Page unavailable");
      const data = pageResponse([ep("tv1", "第1集", "2026-01-01")], { has_next: "true", next_page_context: "next" });
      return { data: data as T, statusCode: 200, headers: {} };
    },
  });
  const episodes = await new TencentScraper().getEpisodes("cid=partial", undefined, { listAll: true });
  expect(episodes.map((item) => item.episodeId)).toEqual(["cid=partial&vid=tv1"]);
});

describe("Tencent variety full list", () => {
  const maoFirstPage = pageResponse([
    ep("y0040vgh12b", "第1期：廖俊涛到访，毛不易李雪琴聊北漂", "2021-11-01", "2"),
    ep("u00417xs7yu", "第2期：杨迪带搞怪搬家礼，传授省钱绝招", "2021-11-08", "3"),
    chapter("2021冬", "mzc00200xkb43kw", "1"),
    chapter("2023冬"),
    chapter("2024春"),
    chapter("2024秋"),
    chapter("2025春"),
    // 同系列其他节目也以章节条目出现，cid 不同，不能当成本节目的章节。
    { ...chapter("毛雪汪 第二季", "mzc00200other00"), page_context: "cid=mzc00200other00&lid=90284&req_type=0" },
  ]);
  const maoChapters: Record<string, ReturnType<typeof pageResponse>> = {
    "2023冬": pageResponse([ep("a1", "第1期：2023冬的第1期", "2023-12-04")]),
    "2024春": pageResponse([ep("b1", "第1期：2024春的第1期", "2024-03-04")]),
    "2024秋": pageResponse(
      [
        ep("t4100xc60va", "百期迎宾特辑：毛毛雪琴绞尽脑汁送“壕礼”", "2024-10-28"),
        ep("t4100cguxay", "第100期：百期宴开席！小辣好妹妹红毯大秀", "2024-11-04"),
      ],
      { has_next: "true", next_page_context: "chapter_name=2024秋&list_page_context=page_context%3Apg%3D1%3B" },
    ),
    "2024秋#2": pageResponse([ep("g4100next01", "第109期：E人的爱", "2025-01-06")]),
    "2025春": pageResponse([ep("c1", "第1期：2025春的第1期", "2025-03-03")]),
  };
  const mockMao = (requests: string[]) =>
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<T>(_url: string, body: unknown) {
        const pageContext = pageContextOf(body);
        requests.push(pageContext);
        const chapterName = decodeURIComponent(/chapter_name=([^&]*)/.exec(pageContext)?.[1] ?? "");
        const data = !pageContext
          ? maoFirstPage
          : pageContext.includes("list_page_context")
            ? maoChapters[`${chapterName}#2`]
            : maoChapters[chapterName];
        if (!data) throw new Error(`Unexpected page_context ${pageContext}`);
        return { data: data as T, statusCode: 200, headers: {} };
      },
    });

  test("按年分章节的综艺：按播出年份只读那几个章节，期号对上后带章节名", async () => {
    const requests: string[] = [];
    mockMao(requests);

    const episodes = await new TencentScraper().getEpisodes("cid=mzc00200xkb43kw", 100, {
      episodeName: "第100期",
      airDate: "2024-11-04",
    });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "cid=mzc00200xkb43kw&vid=t4100cguxay",
        episodeTitle: "[2024秋] 第100期：百期宴开席！小辣好妹妹红毯大秀",
        episodeNumber: 100,
        airDate: "2024-11-04",
      }),
    ]);
    // 首页 + 2023冬、2024春、2024秋 + 2024秋第二页；2021冬、2025春和别的 cid 都不读。
    expect(requests.map((ctx) => /chapter_name=([^&]*)/.exec(ctx)?.[1] ?? "")).toEqual([
      "",
      encodeURIComponent("2023冬"),
      encodeURIComponent("2024春"),
      encodeURIComponent("2024秋"),
      "2024秋",
    ]);
  });

  test("秋季章节跨年播到次年初时，按次年的播出日期也能找到", async () => {
    const requests: string[] = [];
    mockMao(requests);

    const episodes = await new TencentScraper().getEpisodes("cid=mzc00200xkb43kw", 109, {
      episodeName: "第109期",
      airDate: "2025-01-06",
    });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "cid=mzc00200xkb43kw&vid=g4100next01",
        episodeTitle: "[2024秋] 第109期：E人的爱",
      }),
    ]);
  });

  test("没有播出日期时读全部章节，旧章节的同号期不会被当成唯一结果", async () => {
    const requests: string[] = [];
    mockMao(requests);

    const episodes = await new TencentScraper().getEpisodes("cid=mzc00200xkb43kw", 1, { episodeName: "第1期" });

    expect(episodes.map((episode) => episode.episodeTitle).sort()).toEqual([
      "[2021冬] 第1期：廖俊涛到访，毛不易李雪琴聊北漂",
      "[2023冬] 第1期：2023冬的第1期",
      "[2024春] 第1期：2024春的第1期",
      "[2025春] 第1期：2025春的第1期",
    ]);
    expect(requests.some((ctx) => ctx.includes("mzc00200other00"))).toBe(false);
  });

  test("列全部期时顺着 next_page_context 翻完正片", async () => {
    const requests: unknown[] = [];
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Unexpected GET request");
      },
      async post<T>(_url: string, body: unknown) {
        requests.push(body);
        const pageContext = pageContextOf(body);
        const data = !pageContext
          ? pageResponse(
              [
                ep("r4102dbfsrv", "第1期上：刺激开局！三人约会暗潮汹涌", "2026-06-01"),
                // 「陪看」等衍生标签也长得像章节条目，不能去读。
                {
                  ...chapter("陪看", "mzc00200x8zylq0"),
                  page_context:
                    "chapter_name=陪看&cid=mzc00200x8zylq0&report.tab_id=陪看&report.tab_type=derivative&req_type=0",
                },
              ],
              {
                has_next: "true",
                next_page_context: "chapter_name=正片&cid=mzc00200x8zylq0&list_page_context=page_context%3Apg%3D1%3B",
              },
            )
          : pageResponse([ep("x7upper0001", "第7期上：真心叩问，全员迎来爆灯", "2026-07-13")]);
        return { data: data as T, statusCode: 200, headers: {} };
      },
    });

    const episodes = await new TencentScraper().getEpisodes("cid=mzc00200x8zylq0", undefined, {
      episodeName: "第7期上",
    });

    expect(episodes).toEqual([
      expect.objectContaining({ episodeId: "cid=mzc00200x8zylq0&vid=x7upper0001", episodePart: "upper" }),
    ]);
    expect(requests).toHaveLength(2);
    // 翻页请求必须带 page_size，否则接口只回 {"ret":0}。
    expect(requests[1]).toEqual(expect.objectContaining({ page_params: expect.objectContaining({ page_size: "30" }) }));
  });
});
