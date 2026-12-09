import { describe, expect, test } from "@rstest/core";
import { initializeFetchAdapter } from "./runtime";
import { IqiyiScraper } from "./scrapers/iqiyi";

describe("iQiyi exact episode routing", () => {
  test("keeps a proven exact tvId and maps it to the requested sequential client episode", async () => {
    initializeFetchAdapter({
      async get<_T>() {
        throw new Error("Exact iQiyi tvId must not be revalidated against an album list");
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const scraper = new IqiyiScraper();
    const [episode] = await scraper.getEpisodes("entityId=8837160335043100&episodeId=8837160335043100", 11, {
      episodeName: "第4期中 Rapeter替爷爷写下跨时空情书",
      airDate: "2026-07-18",
    });

    expect(episode).toEqual({
      provider: "iqiyi",
      episodeId: "entityId=8837160335043100&episodeId=8837160335043100",
      episodeTitle: "第4期中 Rapeter替爷爷写下跨时空情书",
      episodeNumber: 11,
      episodePart: "middle",
      episodeEdition: "main",
      airDate: "2026-07-18",
    });
  });
});

describe("iQiyi album episode list", () => {
  // 按 media-ref 录下的拔刺（专辑 6766770279129701）lw 响应裁剪：预告夹在正片中间，集号在 album_order。
  const ALBUM_ID = 6766770279129701;
  const feature = (tvId: number, order: number, title: string) => ({
    qipu_id: tvId,
    album_order: order,
    title,
    short_display_name: title,
    content_type: 1,
    mark_type_show: 4,
  });
  const preview = (tvId: number, order: number) => ({
    qipu_id: tvId,
    album_order: order,
    title: String(order),
    short_display_name: String(order),
    content_type: 3,
    mark_type_show: 18,
  });
  const lwResponse = {
    status_code: 0,
    data: {
      template: {
        tabs: [
          {
            tab_id: "1",
            tab_title: "选集",
            blocks: [
              {
                bk_id: "selector_bk",
                bk_type: "album_episodes",
                data: {
                  data: [
                    // 同系列另一季的分组，不能混进来。
                    {
                      entity_id: 1111111111111101,
                      videos: { feature_paged: { "1-1": [feature(9000000000000200, 2, "第一季")] } },
                    },
                    {
                      entity_id: ALBUM_ID,
                      videos: {
                        page_keys: ["1-3"],
                        feature_paged: {
                          "1-3": [
                            feature(4831144092273300, 1, "第1集：开场"),
                            preview(3878171065268900, 2),
                            feature(8871653467132000, 2, "第2集：转折"),
                            feature(7276145596075400, 3, "第3集：结局"),
                          ],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
  };

  test("only keeps the requested album's features, numbered by album_order", async () => {
    initializeFetchAdapter({
      async get<T>(url: string) {
        const data = url.includes("/video/video/baseinfo/4831144092273300")
          ? { data: { tvId: 4831144092273300, albumId: ALBUM_ID, durationSec: 2700 } }
          : url.includes("/lw/base_info")
            ? lwResponse
            : undefined;
        if (!data) throw new Error(`Unexpected request: ${url}`);
        return { data: data as T, statusCode: 200, headers: {} };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const scraper = new IqiyiScraper();
    const episodes = await scraper.getEpisodes("entityId=4831144092273300");
    expect(episodes.map((episode) => [episode.episodeNumber, episode.episodeId])).toEqual([
      [1, "entityId=4831144092273300&episodeId=4831144092273300"],
      [2, "entityId=8871653467132000&episodeId=8871653467132000"],
      [3, "entityId=7276145596075400&episodeId=7276145596075400"],
    ]);

    const [second, ...rest] = await scraper.getEpisodes("entityId=4831144092273300", 2);
    expect(second.episodeId).toBe("entityId=8871653467132000&episodeId=8871653467132000");
    expect(rest).toEqual([]);
  });
});

describe("iQiyi variety air date", () => {
  // 按奇葩说第4季（专辑 206033301）的 lw 响应裁剪：综艺分组在 source_selector_bk，每期带 publish_date。
  const issue = (tvId: number, title: string, publishDate: string) => ({
    qipu_id: tvId,
    album_order: 0,
    title,
    short_display_name: title,
    content_type: 1,
    mark_type_show: 0,
    publish_date: publishDate,
  });
  const lwResponse = {
    status_code: 0,
    data: {
      template: {
        tabs: [
          {
            tab_id: "1",
            tab_title: "选集",
            blocks: [
              {
                bk_id: "source_selector_bk",
                bk_type: "video_list",
                data: {
                  data: [
                    {
                      entity_id: 206033301,
                      videos: [
                        {
                          data: [
                            issue(644208900, "第2期 奋斗城市污染严重走吗", "20170401"),
                            issue(647571000, "第4期 不给人添麻烦是美德吗", "20170408"),
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
  };

  test("综艺分集带上线日期，没有期号时按播出日期挑出那一期", async () => {
    initializeFetchAdapter({
      async get<T>(url: string) {
        if (!url.includes("/lw/base_info")) throw new Error(`Unexpected request: ${url}`);
        return { data: lwResponse as T, statusCode: 200, headers: {} };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const episodes = await new IqiyiScraper().getEpisodes("entityId=206033301", 9, { airDate: "2017-04-08" });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "entityId=647571000&episodeId=647571000",
        episodeTitle: "第4期 不给人添麻烦是美德吗",
        airDate: "2017-04-08",
      }),
    ]);
  });
});
