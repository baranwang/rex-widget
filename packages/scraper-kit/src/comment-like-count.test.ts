import { describe, expect, test } from "@rstest/core";
import type { HttpAdapterRequestOptions, HttpResponse } from "./runtime";
import { initializeFetchAdapter } from "./runtime";
import { providerCommentItemSchema } from "./scrapers/base";
import { BilibiliScraper } from "./scrapers/bilibili";
import { biliproto } from "./scrapers/bilibili/dm.proto";
import { iqiyiCommentsResponseSchema } from "./scrapers/iqiyi/schema";
import { mgtvCommentResponseSchema } from "./scrapers/mgtv/schema";
import { tencentSegmentSchema } from "./scrapers/tencent/schema";
import { youkuDanmuResultSchema } from "./scrapers/youku/schema";

// 字段名和取值形状照各平台真实返回（2026-12 抓取）裁剪。
describe("comment likeCount", () => {
  test("base schema accepts numeric strings and drops garbage", () => {
    const base = { timestamp: 1, content: "x" };
    expect(providerCommentItemSchema.parse({ ...base, likeCount: "274" }).likeCount).toBe(274);
    expect(providerCommentItemSchema.parse({ ...base, likeCount: 0 }).likeCount).toBe(0);
    expect(providerCommentItemSchema.parse(base).likeCount).toBeUndefined();
    expect(providerCommentItemSchema.parse({ ...base, likeCount: "abc" }).likeCount).toBeUndefined();
    expect(providerCommentItemSchema.parse({ ...base, likeCount: -1 }).likeCount).toBeUndefined();
  });

  test("tencent reads up_count", () => {
    const result = tencentSegmentSchema.parse({
      barrage_list: [
        { id: "1", content: "终于上映啦", time_offset: "120000", up_count: "274", content_style: "" },
        { id: "2", content: "没赞", time_offset: "121000", up_count: "0", content_style: "" },
        { id: "3", content: "缺字段", time_offset: "122000", content_style: "" },
      ],
    });
    expect(result.barrage_list.map((item) => item?.likeCount)).toEqual([274, 0, undefined]);
  });

  test("iqiyi reads likeCount", () => {
    const result = iqiyiCommentsResponseSchema.parse({
      danmu: {
        data: {
          entry: [
            {
              int: 0,
              list: {
                bulletInfo: [
                  { contentId: "1", content: "这个画面构图厉害", showTime: 301, color: "FFFFFF", likeCount: 1328 },
                  { contentId: "2", content: "无", showTime: 302, color: "FFFFFF" },
                ],
              },
            },
          ],
        },
      },
    });
    expect(result.map((item) => item.likeCount)).toEqual([1328, undefined]);
  });

  test("youku reads extFields.voteUp", () => {
    const result = youkuDanmuResultSchema.parse({
      data: {
        result: [
          { id: 1, content: "开播大吉", playat: 120558, propertis: "{}", extFields: { grade: 3, voteUp: 603 } },
          { id: 2, content: "无扩展字段", playat: 120600, propertis: "{}" },
        ],
      },
    });
    expect(result.data.result.map((item) => item?.likeCount)).toEqual([603, undefined]);
  });

  test("mgtv reads v2_up_count", () => {
    const result = mgtvCommentResponseSchema.parse({
      data: {
        items: [
          { ids: "1", content: "哈哈哈", time: 180940, v2_up_count: 446 },
          { ids: "2", content: "无", time: 181000 },
        ],
      },
    });
    expect(result.map((item) => item.likeCount)).toEqual([446, undefined]);
  });

  test("bilibili reads like_num from protobuf", async () => {
    const reply = biliproto.community.service.dm.v1.DmSegMobileReply.encode({
      elems: [{ id: 1, progress: 1000, mode: 1, color: 16777215, content: "啊啊啊就是这个声音", likeNum: 42 }],
    }).finish();
    initializeFetchAdapter({
      async get<T>(url: string, _options?: HttpAdapterRequestOptions): Promise<HttpResponse<T>> {
        if (url.includes("/pgc/view/web/ep/list")) {
          return {
            data: {
              code: 0,
              result: {
                episodes: [{ aid: 1, cid: 2, badge: "", duration: 1, title: "1", show_title: "1", long_title: "" }],
              },
            } as T,
            statusCode: 200,
            headers: {},
          };
        }
        return { data: Buffer.from(reply).toString("base64") as T, statusCode: 200, headers: {} };
      },
      async post<_T>() {
        throw new Error("Unexpected POST request");
      },
    });
    const comments = await new BilibiliScraper().getComments("seasonId=3&aid=1&cid=2", "1");
    expect(comments?.[0]?.likeCount).toBe(42);
  });
});
