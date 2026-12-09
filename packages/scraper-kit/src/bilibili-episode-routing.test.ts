import { describe, expect, test } from "@rstest/core";
import { initializeFetchAdapter } from "./runtime";
import { BilibiliScraper } from "./scrapers/bilibili";

describe("Bilibili episode routing", () => {
  test("keeps ordinary series sequential after skipping previews", async () => {
    initializeFetchAdapter({
      async get<T>(url: string) {
        expect(url).toContain("season_id=ordinary-series");
        return {
          data: {
            code: 0,
            result: {
              episodes: [
                {
                  aid: 101,
                  cid: 201,
                  badge: "",
                  duration: 1_200_000,
                  title: "1",
                  show_title: "第1集",
                  long_title: "第一集",
                },
                {
                  aid: 102,
                  cid: 202,
                  badge: "预告",
                  duration: 60_000,
                  title: "预告",
                  show_title: "预告",
                  long_title: "预告",
                },
                {
                  aid: 104,
                  cid: 204,
                  badge: "",
                  duration: 60_000,
                  title: "花絮第1期",
                  show_title: "幕后花絮第1期",
                  long_title: "拍摄花絮",
                },
                {
                  aid: 103,
                  cid: 203,
                  badge: "",
                  duration: 1_200_000,
                  title: "2",
                  show_title: "第2集",
                  long_title: "第二集",
                },
              ],
            },
          } as T,
          statusCode: 200,
          headers: {},
        };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const episodes = await new BilibiliScraper().getEpisodes("seasonId=ordinary-series", 2, {
      episodeName: "第二集",
    });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "seasonId=ordinary-series&aid=103&cid=203",
        episodeTitle: "第2集",
        episodeNumber: 2,
        episodePart: "whole",
        episodeEdition: "main",
      }),
    ]);
  });

  test("maps a proven exact source issue to the requested client episode", async () => {
    initializeFetchAdapter({
      async get<T>(url: string) {
        expect(url).toContain("season_id=variety-series");
        return {
          data: {
            code: 0,
            result: {
              episodes: [
                {
                  aid: 104,
                  cid: 204,
                  badge: "",
                  duration: 1_200_000,
                  title: "4",
                  show_title: "第4期下",
                  long_title: "高空滑翔伞",
                },
              ],
            },
          } as T,
          statusCode: 200,
          headers: {},
        };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const episodes = await new BilibiliScraper().getEpisodes("seasonId=variety-series&aid=104&cid=204", 8, {
      episodeName: "第四期下",
    });

    expect(episodes).toEqual([
      expect.objectContaining({
        episodeId: "seasonId=variety-series&aid=104&cid=204",
        episodeNumber: 8,
        episodePart: "lower",
      }),
    ]);
  });

  test("综艺分集按北京时间带上线日期，没有期号时按播出日期挑出那一期", async () => {
    const issue = (aid: number, title: string, pubTime: number) => ({
      aid,
      cid: aid + 100,
      badge: "",
      duration: 3_600_000,
      title,
      show_title: title,
      long_title: "",
      pub_time: pubTime,
    });
    initializeFetchAdapter({
      async get<T>() {
        return {
          data: {
            code: 0,
            result: {
              episodes: [
                // 2024-11-01 20:00 北京时间
                issue(1, "第1期", 1730462400),
                // 2024-11-09 00:30 北京时间，UTC 还是 11-08
                issue(2, "第2期", 1731083400),
              ],
            },
          } as T,
          statusCode: 200,
          headers: {},
        };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });

    const episodes = await new BilibiliScraper().getEpisodes("seasonId=variety", 5, { airDate: "2024-11-09" });

    expect(episodes).toEqual([
      expect.objectContaining({ episodeId: "seasonId=variety&aid=2&cid=102", airDate: "2024-11-09" }),
    ]);
  });
});
