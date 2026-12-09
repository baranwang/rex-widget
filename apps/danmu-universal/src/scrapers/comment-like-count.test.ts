import { expect, test } from "@rstest/core";
import { formatLikeCount, Scraper } from ".";
import type { ProviderCommentItem } from "./base";

// 与 comment-color.test.ts 一样走公开的取弹幕路径，结束后恢复 provider 方法。
async function withComments(
  byProvider: Record<string, ProviderCommentItem[]>,
  run: (scraper: Scraper) => Promise<void>,
) {
  const scraper = new Scraper();
  const restorations: Array<() => void> = [];
  for (const [provider, comments] of Object.entries(byProvider)) {
    const source = scraper.scraperMap[provider];
    const originalGetSegments = source.getSegments;
    const originalGetComments = source.getComments;
    source.getSegments = async () => [{ provider, segmentId: "s1", startTime: 0 }];
    source.getComments = async () => comments;
    restorations.push(() => {
      source.getSegments = originalGetSegments;
      source.getComments = originalGetComments;
    });
  }
  try {
    await run(scraper);
  } finally {
    restorations.forEach((restore) => {
      restore();
    });
  }
}

const item = (id: string, content: string, likeCount?: number, timestamp = 1): ProviderCommentItem => ({
  id,
  timestamp,
  mode: 1,
  color: 16777215,
  content,
  likeCount,
});

const comments = [
  item("a", "终于上映啦！腾哥影帝实至名归！", 274),
  item("b", "刚好 50", 50),
  item("c", "49 赞", 49),
  item("d", "10 赞", 10),
  item("e", "9 赞", 9),
  item("f", "没有点赞字段"),
  item("g", "上万", 12345),
];

const setMinLikeCount = (scraper: Scraper, value?: string, aggregation = "true") =>
  scraper.setGlobalParams({
    ...(value === undefined ? {} : { "global.content.minLikeCount": value }),
    "global.content.aggregation": aggregation,
  } as BaranwangDanmuUniversal.GlobalParams);

test("formatLikeCount", () => {
  expect(formatLikeCount(274)).toBe("♡274");
  expect(formatLikeCount(9999)).toBe("♡9999");
  expect(formatLikeCount(10000)).toBe("♡1万");
  expect(formatLikeCount(12345)).toBe("♡1.2万");
});

test("like count is hidden by default and when off", async () => {
  await withComments({ tencent: comments }, async (scraper) => {
    for (const value of [undefined, "0"]) {
      setMinLikeCount(scraper, value);
      const result = await scraper.getDanmuWithSegmentTimeByVideoId("tencent:test", 0);
      expect(result.map((r) => r.m)).toEqual(comments.map((c) => c.content));
    }
  });
});

test.each([
  [
    "10",
    [
      "终于上映啦！腾哥影帝实至名归！ ♡274",
      "刚好 50 ♡50",
      "49 赞 ♡49",
      "10 赞 ♡10",
      "9 赞",
      "没有点赞字段",
      "上万 ♡1.2万",
    ],
  ],
  [
    "50",
    ["终于上映啦！腾哥影帝实至名归！ ♡274", "刚好 50 ♡50", "49 赞", "10 赞", "9 赞", "没有点赞字段", "上万 ♡1.2万"],
  ],
  ["100", ["终于上映啦！腾哥影帝实至名归！ ♡274", "刚好 50", "49 赞", "10 赞", "9 赞", "没有点赞字段", "上万 ♡1.2万"]],
])("minLikeCount %s only marks comments at or above it", async (value, expected) => {
  await withComments({ tencent: comments }, async (scraper) => {
    setMinLikeCount(scraper, value);
    const result = await scraper.getDanmuWithSegmentTimeByVideoId("tencent:test", 0);
    expect(result.map((r) => r.m)).toEqual(expected);
  });
});

test("aggregation keeps the max like count after the × N suffix", async () => {
  const duplicates = [item("x1", "前来报到", 3, 2), item("x2", "前来报到", 136, 1), item("x3", "前来报到", 50, 3)];
  await withComments({ tencent: duplicates, bilibili: [item("y1", "前来报到", 20, 4)] }, async (scraper) => {
    setMinLikeCount(scraper, "10", "true");
    const merged = await scraper.getDanmuWithSegmentTimeByVideoId("tencent:test,bilibili:test", 0);
    expect(merged.map((r) => r.m)).toEqual(["前来报到 × 4 ♡136"]);

    setMinLikeCount(scraper, "10", "false");
    const separate = await scraper.getDanmuWithSegmentTimeByVideoId("tencent:test,bilibili:test", 0);
    expect(separate.map((r) => r.m)).toEqual(["前来报到", "前来报到 ♡136", "前来报到 ♡50", "前来报到 ♡20"]);
  });
});
