import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../../index";
import { initializeFetchAdapter } from "../../libs/fetch";
import { getIqiyiChartOptions, IqiyiChartClient, parseIqiyiTags, resolveIqiyiChart } from "./index";

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };

const mockGet = () => {
  const get = rs.fn();
  initializeFetchAdapter({ ...realAdapter, get });
  return get;
};

beforeEach(() => {
  Widget.storage.clear();
});

afterEach(() => {
  rs.restoreAllMocks();
  initializeFetchAdapter(realAdapter);
});

describe("iQIYI dynamic options & tag parser", () => {
  test("各频道返回独立榜单选项，切换频道时非法 chart 自动回落热播榜", () => {
    expect(getIqiyiChartOptions("tv").map((o) => o.value)).toContain("8014138172289033");
    expect(getIqiyiChartOptions("movie").map((o) => o.value)).toContain("-22");
    expect(getIqiyiChartOptions("cartoon").map((o) => o.value)).toContain("6234934322090433");

    expect(resolveIqiyiChart("tv", "-22").value).toBe("0");
    expect(resolveIqiyiChart("movie", "-22").title).toBe("票房榜");
  });

  test("parseIqiyiTags 正确拆分年份与题材标签", () => {
    expect(parseIqiyiTags("2026 / 悬疑 罪案 / 林柏叡 晏紫东")).toEqual({
      releaseDate: "2026",
      genreTitle: "悬疑 / 罪案",
    });
    expect(parseIqiyiTags("动作 犯罪 / 张三")).toEqual({
      genreTitle: "动作 / 犯罪",
    });
    expect(parseIqiyiTags("")).toEqual({});
  });
});

describe("IqiyiChartClient", () => {
  test("拉取爱奇艺电视剧飙升榜并解析 aid、年份、题材、HTTPS 图片与页码", async () => {
    const get = mockGet().mockResolvedValueOnce({
      data: {
        code: "0",
        data: {
          items: [
            {
              name: "榜单名称",
              subCardTitle: "按飙升幅度排行",
              contents: [
                {
                  title: "拔刺",
                  img: "https://pic6.iqiyipic.com/image/20261207/a_101822594_m_601_m6.jpg",
                  imageCover: "http://pic6.iqiyipic.com/image/20261207/a_101822594_m_601_m6_480_270.webp",
                  desc: "警匪对决剧情",
                  tags: "2026 / 悬疑 罪案 / 林柏叡 晏紫东",
                  promptDesc: "警匪同谋正邪对决",
                  aid: "6766770279129701",
                  id: "6766770279129701",
                  tvid: "4831144092273300",
                  order: 1,
                  channelId: 2,
                },
              ],
            },
          ],
        },
      },
      statusCode: 200,
      headers: {},
    });

    const client = new IqiyiChartClient();
    const items = await client.fetchChart("tv", "-1", 2);

    expect(get).toHaveBeenCalledOnce();
    const requestUrl = get.mock.calls[0][0] as string;
    expect(requestUrl).toContain("category_id=2");
    expect(requestUrl).toContain("channelId=2");
    expect(requestUrl).toContain("tag=-1");
    expect(requestUrl).toContain("page_st=-1");
    expect(requestUrl).toContain("pg_num=2");

    expect(items).toEqual([
      {
        platform: "iqiyi",
        nativeId: "6766770279129701",
        title: "拔刺",
        subtitle: "警匪同谋正邪对决",
        description: "警匪对决剧情",
        mediaType: "tv",
        rank: 26,
        posterUrl: "https://pic6.iqiyipic.com/image/20261207/a_101822594_m_601_m6.jpg",
        backdropUrl: "https://pic6.iqiyipic.com/image/20261207/a_101822594_m_601_m6_480_270.webp",
        releaseDate: "2026",
        genreTitle: "悬疑 / 罪案",
      },
    ]);
  });

  test("全站总榜按条目的 channelId 推断电影/剧集/纪录片媒体类型", async () => {
    mockGet().mockResolvedValueOnce({
      data: {
        code: "0",
        data: {
          items: [
            {
              contents: [
                { title: "猎虎贰", aid: "8294094056251500", channelId: 1 },
                { title: "两京十五日", aid: "5585179985456401", channelId: 2 },
                { title: "不系之舟", aid: "3578963200359601", channelId: 3 },
              ],
            },
          ],
        },
      },
      statusCode: 200,
      headers: {},
    });

    const client = new IqiyiChartClient();
    const items = await client.fetchChart("all", "0", 1);

    expect(
      items.map((item) => ({
        title: item.title,
        mediaType: item.mediaType,
        allowMovieFallback: item.allowMovieFallback,
      })),
    ).toEqual([
      { title: "猎虎贰", mediaType: "movie", allowMovieFallback: undefined },
      { title: "两京十五日", mediaType: "tv", allowMovieFallback: undefined },
      { title: "不系之舟", mediaType: "tv", allowMovieFallback: true },
    ]);
  });
});
