import { afterEach, beforeEach, describe, expect, rs, test } from "@rstest/core";
import "../../index";
import { initializeFetchAdapter } from "../../libs/fetch";
import { getTencentChartOptions, resolveTencentChart, TencentChartClient } from "./index";

const realAdapter = { get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) };

const mockHttp = () => {
  const get = rs.fn();
  const post = rs.fn();
  initializeFetchAdapter({ get, post });
  return { get, post };
};

const makeTvShelfPageResponse = () => ({
  data: {
    ret: 0,
    data: {
      CardList: [
        {
          id: "20190529006317",
          type: "pc_shelves",
          params: {
            multi_tab: JSON.stringify([
              { tab_mvl_sub_mod_id: "792ac_19e77Sub_107", tab_name: "即将上线", tab_type: "coming_soon" },
              {
                rank_channel_id: "100113",
                rank_name: "Soar",
                rank_page_size: "12",
                tab_mvl_sub_mod_id: "792ac_19e77Sub_1b2",
                tab_name: "飙升榜",
                tab_type: "hot_rank",
                tab_vl_data_src: "f5200deb4596bbf3",
              },
            ]),
          },
          flip_infos: {
            change: {
              page_strategy_id: "",
              page_module_id: "792ac_19e77",
              module_strategy_id: {},
              sub_module_id: "20251106065177",
              flip_params: {
                is_mvl: "1",
                mvl_strategy_info: '{"default_strategy_id":"strat1"}',
                page_id: "scms_shake",
                page_num: "0",
                page_type: "scms_shake",
                source_key: "100113",
                un_policy_id: "strat1",
              },
              relace_children_key: [],
            },
          },
        },
      ],
    },
  },
  statusCode: 200,
  headers: {},
});

const makeMovieShelfPageResponse = () => ({
  data: {
    ret: 0,
    data: {
      CardList: [
        {
          id: "20190621006455",
          type: "pc_shelves",
          params: {
            multi_tab: JSON.stringify([
              {
                is_recommend_type: "1",
                tab_mvl_sub_mod_id: "792ac_195f1Sub_132",
                tab_name: "最新",
                tab_type: "new_film",
              },
              {
                is_recommend_type: "1",
                tab_mvl_sub_mod_id: "792ac_195f1Sub_100",
                tab_name: "高分",
                tab_type: "high_score",
              },
            ]),
          },
          flip_infos: {
            change: {
              page_strategy_id: "",
              page_module_id: "792ac_195f1",
              module_strategy_id: {},
              sub_module_id: "20190621006455",
              flip_params: {
                is_mvl: "1",
                mvl_strategy_info: '{"default_strategy_id":"movie-strat"}',
                page_id: "scms_shake",
                page_num: "0",
                page_type: "scms_shake",
                source_key: "100173",
              },
              relace_children_key: [],
            },
          },
        },
      ],
    },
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

describe("Tencent dynamic options", () => {
  test("每个频道返回对应的榜单选项，切换频道时非法 chart 自动回落首项", () => {
    expect(getTencentChartOptions("all").map((o) => o.value)).toEqual(["hotsearch:0"]);
    expect(getTencentChartOptions("tv").map((o) => o.value)).toContain("hot_rank:Soar");
    expect(getTencentChartOptions("movie").map((o) => o.value)).toContain("tab:high_score");
    expect(getTencentChartOptions("variety").map((o) => o.value)).toContain("hot_rank:Game");

    expect(resolveTencentChart("movie", "hot_rank:FemaleLike").value).toBe("hot_rank:HotPlay");
    expect(resolveTencentChart("tv", "hot_rank:WatchNtimes").value).toBe("hot_rank:WatchNtimes");
  });
});

describe("TencentChartClient", () => {
  test("拉取热搜榜并按 VideoType 推断媒体类型与翻页参数", async () => {
    const { get } = mockHttp();
    get.mockResolvedValueOnce({
      data: {
        data: {
          ErrCode: 0,
          Results: [
            {
              ChannelID: "0",
              ChannelName: "热搜",
              Result: {
                TotalNum: 100,
                ListInfo: [
                  {
                    ID: "mzc001",
                    Query: "此刻的生活",
                    SecondTitle: "中女天团集结",
                    HzImgURL: "https://example.com/1.jpg",
                    VideoType: "2",
                  },
                  {
                    ID: "mzc002",
                    Query: "欢迎来龙餐馆",
                    SecondTitle: "爆笑开张",
                    HzImgURL: "https://example.com/2.jpg",
                    VideoType: "1",
                  },
                ],
              },
            },
          ],
        },
      },
      statusCode: 200,
      headers: {},
    });

    const client = new TencentChartClient();
    const items = await client.fetchChart("all", "hotsearch:0", 2);

    expect(get).toHaveBeenCalledOnce();
    expect(get.mock.calls[0][0]).toContain("ChannelID=0");
    expect(get.mock.calls[0][0]).toContain("PageNum=1");
    expect(items).toEqual([
      {
        platform: "tencent",
        nativeId: "mzc001",
        title: "此刻的生活",
        subtitle: "中女天团集结",
        mediaType: "tv",
        rank: 21,
        backdropUrl: "https://example.com/1.jpg",
      },
      {
        platform: "tencent",
        nativeId: "mzc002",
        title: "欢迎来龙餐馆",
        subtitle: "爆笑开张",
        mediaType: "movie",
        rank: 22,
        backdropUrl: "https://example.com/2.jpg",
      },
    ]);
  });

  test("电视剧飙升榜通过 getPage 获取策略并支持 flip_context 翻页与回绕保护", async () => {
    const { post } = mockHttp();
    post
      .mockResolvedValueOnce(makeTvShelfPageResponse() as never)
      .mockResolvedValueOnce({
        data: {
          ret: 0,
          data: {
            card: {
              children_list: {
                list: {
                  cards: [
                    {
                      params: {
                        cid: "mzc_p2_1",
                        title: "芈月传",
                        sub_title: "经典古装",
                        rank_num: "13",
                        image_url: "https://example.com/miyue.jpg",
                      },
                    },
                  ],
                },
              },
            },
          },
        },
        statusCode: 200,
        headers: {},
      } as never)
      // 第 3 页模拟服务端回绕到第 1 名，应该直接返回空数组
      .mockResolvedValueOnce({
        data: {
          ret: 0,
          data: {
            card: {
              children_list: {
                list: {
                  cards: [{ params: { cid: "mzc_wrap", title: "此刻的生活", rank_num: "1" } }],
                },
              },
            },
          },
        },
        statusCode: 200,
        headers: {},
      } as never);

    const client = new TencentChartClient();
    const page2 = await client.fetchChart("tv", "hot_rank:Soar", 2);

    expect(page2).toHaveLength(1);
    expect(page2[0]).toMatchObject({ nativeId: "mzc_p2_1", title: "芈月传", rank: 13, mediaType: "tv" });

    const [, cardBody] = post.mock.calls[1] as unknown as [
      string,
      { page_params: Record<string, string>; flip_info: { flip_params: Record<string, string> } },
    ];
    expect(cardBody.page_params.rank_name).toBe("Soar");
    expect(cardBody.flip_info.flip_params.page_num).toBe("1");
    expect(cardBody.flip_info.flip_params.flip_context).toBe("page_num=1&offset=12");

    // 第二次请求复用已缓存的 shelf，不会再调 getPage
    const page3 = await client.fetchChart("tv", "hot_rank:Soar", 3);
    expect(page3).toEqual([]);
    expect(post).toHaveBeenCalledTimes(3);
  });

  test("电影热播榜复用电视剧 hot_rank 模板并替换为电影频道 ID，单页推荐 Tab 第 2 页返回空", async () => {
    const { post } = mockHttp();
    post
      .mockResolvedValueOnce(makeMovieShelfPageResponse() as never)
      .mockResolvedValueOnce(makeTvShelfPageResponse() as never)
      .mockResolvedValueOnce({
        data: {
          ret: 0,
          data: {
            card: {
              children_list: {
                list: {
                  cards: [{ params: { cid: "mov1", title: "欢迎来龙餐馆", rank_num: "1" } }],
                },
              },
            },
          },
        },
        statusCode: 200,
        headers: {},
      } as never);

    const client = new TencentChartClient();
    const hotMovies = await client.fetchChart("movie", "hot_rank:HotPlay", 1);

    expect(hotMovies[0]).toMatchObject({ nativeId: "mov1", title: "欢迎来龙餐馆", mediaType: "movie" });
    const [, cardBody] = post.mock.calls[2] as unknown as [
      string,
      { page_params: Record<string, string>; flip_info: { flip_params: Record<string, string> } },
    ];
    expect(cardBody.page_params.rank_channel_id).toBe("100173");
    expect(cardBody.flip_info.flip_params.source_key).toBe("100173");

    // 单页推荐 Tab（最新）第 2 页不重复发 getCard，直接返回 []
    const newMoviesPage2 = await client.fetchChart("movie", "tab:new_film", 2);
    expect(newMoviesPage2).toEqual([]);
    expect(post).toHaveBeenCalledTimes(3);
  });
});
