import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import "./index";
import { initializeFetchAdapter } from "./libs/fetch";

const first = 4831144092273300;
const second = 8871653467132000;
const albumId = 6766770279129701;
const iqiyi = { id: "iqiyi", uri: `https://www.iqiyi.com/?tvid=${first}` };
const youku = { id: "youku", uri: "https://v.youku.com/v_show/id_v1.html?showid=show-1" };
const request = {
  type: "tv",
  tmdbId: "123456",
  season: "1",
  episode: "2",
  episodeName: "第2集：转折",
  fuzzyMatch: "never",
} as SearchDanmuParams;

const group = (entityId: number, videos: { qipu_id: number; album_order: number; title: string }[]) => ({
  entity_id: entityId,
  videos: { feature_paged: { "1-2": videos } },
});
const album = group(albumId, [
  { qipu_id: first, album_order: 1, title: "第1集：开场" },
  { qipu_id: second, album_order: 2, title: "第2集：转折" },
]);
const otherSeason = group(1111111111111101, [{ qipu_id: 9000000000000200, album_order: 2, title: "另一季第2集" }]);

const youkuVideo = (seq: number) => ({
  id: `v${seq}`,
  show_id: "show-1",
  title: `第${seq}集`,
  seq,
  duration: "2700",
  category: "电视剧",
  link: `https://v.youku.com/v_show/id_v${seq}.html`,
});

function mockPlatforms(
  vendors: { id: string; uri: string }[],
  groups = [album],
  videoAlbumId = albumId,
  mediaRefDocument?: object,
) {
  const requests: URL[] = [];
  const respond = (url: URL) => {
    if (url.pathname.includes("/rexxar/api/v2/movie/")) return { vendors };
    if (url.pathname.endsWith("/lw/base_info")) {
      const block = { bk_id: "selector_bk", bk_type: "album_episodes", data: { data: groups } };
      const tabs = [{ tab_id: "1", tab_title: "选集", blocks: [block] }];
      return { status_code: 0, data: { template: { tabs } } };
    }
    if (url.pathname.startsWith("/video/video/baseinfo/")) {
      return { data: { tvId: Number(url.pathname.split("/").pop()), albumId: videoAlbumId, durationSec: 2700 } };
    }
    if (url.hostname === "cmts.iqiyi.com") {
      const title = url.pathname.includes(`${second}_`) ? "第二集弹幕" : "其他弹幕";
      return `<danmu><data><entry><int>1</int><list>
        <bulletInfo><contentId>abc</contentId><content>${title}</content><showTime>1</showTime></bulletInfo>
        <bulletInfo><contentId>def</contentId><content>来了</content><showTime>2</showTime></bulletInfo>
      </list></entry><entry/></data></danmu>`;
    }
    if (url.hostname === "api.so.360kan.com" && url.pathname === "/index") {
      const row = {
        cat_id: "3",
        id: "294715",
        en_id: "variety",
        cat_name: "综艺",
        titleTxt: "某综艺",
        playlinks: { qiyi: [{ url: "https://www.iqiyi.com/v_2e3b6nv7asw.html", name: "第4期中" }] },
      };
      return { data: { longData: { rows: [row] } } };
    }
    if (url.pathname.endsWith("/videos/show_basic.json")) return youkuVideo(1);
    if (url.pathname.endsWith("/shows/videos.json")) return { total: 2, videos: [youkuVideo(1), youkuVideo(2)] };
    throw new Error(`Unexpected GET ${url}`);
  };
  initializeFetchAdapter({
    async get<T>(url: string) {
      const parsed = new URL(url);
      requests.push(parsed);
      return { data: respond(parsed) as T, statusCode: 200, headers: {} };
    },
    async post<T>(url: string) {
      requests.push(new URL(url));
      const data = url.includes("/movie/imdb/") ? { id: "123456" } : { document: mediaRefDocument };
      return { data: data as T, statusCode: 200, headers: {} };
    },
  });
  return requests;
}

const bulletFiles = (requests: URL[]) =>
  requests.filter((url) => url.hostname === "cmts.iqiyi.com").map((url) => url.pathname.split("/").pop());

beforeEach(() => {
  Widget.storage.clear();
  rs.spyOn(Widget.tmdb, "get").mockResolvedValue({ imdb_id: "tt123456" });
});

afterEach(() => {
  rs.restoreAllMocks();
  initializeFetchAdapter({ get: Widget.http.get.bind(Widget.http), post: Widget.http.post.bind(Widget.http) });
  Widget.storage.clear();
});

test("豆瓣的爱奇艺链接落在第 1 集，搜索、详情和弹幕文件都使用目标季第 2 集", async () => {
  const requests = mockPlatforms([iqiyi], [otherSeason, album]);
  const { animes } = await searchDanmu(request);
  const [detail] = await getDetail({ ...request, ...animes[0] });
  const result = await getComments({ ...request, ...animes[0], commentId: String(detail.episodeId), segmentTime: 0 });

  expect(bulletFiles(requests)).toEqual([`${second}_300_1.z`]);
  expect(result).toMatchObject({ count: 2, comments: [{ m: "第二集弹幕" }, { m: "来了" }] });
  expect(animes).toEqual([
    { animeId: `iqiyi:entityId=${second}&episodeId=${second}`, animeTitle: "[爱奇艺] 第2集：转折" },
  ]);
  expect(detail).toMatchObject({ episodeId: animes[0].animeId, episodeNumber: 2 });
  const albums = requests.filter((url) => url.pathname.endsWith("/lw/base_info"));
  expect(albums.map((url) => url.searchParams.get("entity_id"))).toEqual([String(first)]);
});

test("只有优酷确认了第 2 集时，只给优酷命中，不附带爱奇艺默认视频", async () => {
  const requests = mockPlatforms([iqiyi, youku], []);
  const { animes } = await searchDanmu(request);

  expect(animes).toEqual([{ animeId: "youku:showId=show-1&vid=v2", animeTitle: "[优酷视频] 第2集" }]);
  expect(requests.some((url) => url.pathname.endsWith("/videos/show_basic.json"))).toBe(false);
});

test("多个平台都确认第 2 集时，每个平台只保留一次", async () => {
  mockPlatforms([iqiyi, iqiyi, youku]);
  const { animes } = await searchDanmu(request);
  expect(animes.map((item) => item.animeId)).toEqual([
    `iqiyi:entityId=${second}&episodeId=${second}`,
    "youku:showId=show-1&vid=v2",
  ]);
});

test("MediaRef 把客户端第 14 集换算为爱奇艺第 2 集时，弹幕也用第 2 集", async () => {
  const requests = mockPlatforms([iqiyi], [album], albumId, {
    media: {
      id: "m1",
      type: "MEDIA_TYPE_TV",
      baseline: "tmdb",
      snapshot: { title: "测试", type: "MEDIA_TYPE_TV" },
    },
    variants: [{ id: "v1", namespace: "iqiyi", label: "默认", isDefault: true }],
    associations: [
      {
        id: "a1",
        namespace: "iqiyi",
        nativeId: String(albumId),
        variantId: "v1",
        status: "ASSOCIATION_STATUS_CONFIRMED",
        segments: [{ season: 1, episodeStart: 13, targetEpisodeStart: 1, baseline: "tmdb" }],
      },
    ],
  });
  const params = { ...request, episode: "14", episodeName: "第14集", "global.mediaRef.apiKey": "test" };
  const { animes } = await searchDanmu(params);
  expect(animes).toEqual([
    { animeId: `iqiyi:entityId=${second}&episodeId=${second}`, animeTitle: "[爱奇艺] 第2集：转折" },
  ]);
  const [detail] = await getDetail({ ...params, ...animes[0] });
  await getComments({ ...params, commentId: String(detail.episodeId) });
  expect(bulletFiles(requests)).toEqual([`${second}_300_1.z`]);
  const albums = requests.filter((url) => url.pathname.endsWith("/lw/base_info"));
  expect(albums.map((url) => url.searchParams.get("entity_id"))).toEqual([String(albumId)]);
});

test("豆瓣未命中时，360 已按期核实的爱奇艺分集直接取弹幕", async () => {
  const requests = mockPlatforms([iqiyi], []);
  const params = {
    ...request,
    seriesName: "某综艺",
    episode: "11",
    episodeName: "第4期中",
    fuzzyMatch: "auto",
    qihooSearch: "true",
  } as SearchDanmuParams;
  const { animes } = await searchDanmu(params);
  expect(animes).toHaveLength(1);
  const [detail] = await getDetail({ ...params, ...animes[0] });
  await getComments({ ...params, commentId: String(detail.episodeId) });
  expect(bulletFiles(requests)).toEqual(["8837160335043100_300_1.z"]);
  expect(requests.filter((url) => url.pathname.endsWith("/lw/base_info"))).toHaveLength(1);
});

test("电影保留豆瓣给出的爱奇艺视频，不展开合集", async () => {
  const requests = mockPlatforms([iqiyi]);
  const params = { ...request, type: "movie" as const, episode: undefined, episodeName: undefined };
  const { animes } = await searchDanmu(params);
  const [detail] = await getDetail({ ...params, ...animes[0] });
  await getComments({ ...params, commentId: String(detail.episodeId) });

  expect(bulletFiles(requests)).toEqual([`${first}_300_1.z`]);
  expect(requests.some((url) => url.pathname.endsWith("/lw/base_info"))).toBe(false);
});

test("普通剧没有目标集时，手选的第 2 集决定弹幕文件", async () => {
  const requests = mockPlatforms([iqiyi]);
  const params = { ...request, episode: "9", episodeName: "第9集" };
  const { animes } = await searchDanmu(params);
  expect(animes[0].animeTitle).toContain("手动选");
  const details = await getDetail({ ...params, ...animes[0] });
  expect(details.map((item) => item.episodeNumber)).toEqual([1, 2]);
  expect(requests.filter((url) => url.pathname.endsWith("/lw/base_info"))).toHaveLength(1);
  await getComments({ ...params, commentId: String(details[1].episodeId) });
  expect(bulletFiles(requests)).toEqual([`${second}_300_1.z`]);
});

test("无法区分两个专辑的同号分集时，两季都保留供手选", async () => {
  const sameTitle = group(1111111111111101, [{ qipu_id: 9000000000000200, album_order: 2, title: "第2集：转折" }]);
  const requests = mockPlatforms([iqiyi], [sameTitle, album], 0);
  const { animes } = await searchDanmu(request);
  expect(animes[0].animeTitle).toContain("手动选");
  const details = await getDetail({ ...request, ...animes[0] });
  const candidates = details.filter((item) => item.episodeNumber === 2);
  expect(candidates.map((item) => item.episodeTitle)).toEqual(["[分组 1] 第2集：转折", "[分组 2] 第2集：转折"]);
  await getComments({ ...request, commentId: String(candidates[0].episodeId) });
  expect(bulletFiles(requests)).toEqual(["9000000000000200_300_1.z"]);
});

test("没有集号、期号或播出日期时，列表只有一条也让用户手选", async () => {
  mockPlatforms([iqiyi], [otherSeason]);
  const params = { ...request, episode: undefined, episodeName: undefined };
  const { animes } = await searchDanmu(params);
  expect(animes[0].animeTitle).toContain("手动选");
  const [detail] = await getDetail({ ...params, ...animes[0] });
  expect(detail.episodeNumber).toBe(2);
});

test("所属专辑未知时，即使只有一季有对应集号也不能当作已确认", async () => {
  mockPlatforms([iqiyi], [otherSeason, album], 0);
  const params = { ...request, episode: "1", episodeName: "第1集" };
  const { animes } = await searchDanmu(params);
  expect(animes[0].animeTitle).toContain("手动选");
  expect(await getDetail({ ...params, ...animes[0] })).toHaveLength(3);
});

test("分集表不可用时，默认视频可以手选，但不冒充请求集或触发线索上报", async () => {
  const requests = mockPlatforms([iqiyi], []);
  const params = { ...request, "global.mediaRef.apiKey": "test" };
  const { animes } = await searchDanmu(params);
  expect(animes[0].animeTitle).toContain("集数未核实");
  const [detail] = await getDetail({ ...params, ...animes[0] });
  expect(detail.episodeTitle).toContain("集数未核实");
  expect(detail.episodeNumber).toBeUndefined();
  expect(requests.some((url) => url.pathname.endsWith("/CreateChangeRequest"))).toBe(false);
  await getComments({ ...params, commentId: String(detail.episodeId) });
  expect(bulletFiles(requests)).toEqual([`${first}_300_1.z`]);
});

test("豆瓣跳转链接只有 tvid 时仍保留未核实的视频", async () => {
  const requests = mockPlatforms([{ id: "iqiyi", uri: `iqiyi://play?tvid=${first}` }], []);
  const { animes } = await searchDanmu(request);
  expect(animes[0].animeTitle).toContain("集数未核实");
  const [detail] = await getDetail({ ...request, ...animes[0] });
  await getComments({ ...request, commentId: String(detail.episodeId) });
  expect(bulletFiles(requests)).toEqual([`${first}_300_1.z`]);
});

test("只有优酷 vid 时保留默认视频，不请求空合集", async () => {
  const requests = mockPlatforms([{ id: "youku", uri: "youku://play?vid=v1" }]);
  const { animes } = await searchDanmu(request);
  expect(animes[0].animeTitle).toContain("集数未核实");
  const [detail] = await getDetail({ ...request, ...animes[0] });
  expect(detail.episodeId).toContain("vid=v1");
  expect(requests.some((url) => url.pathname.endsWith("/shows/videos.json"))).toBe(false);
});

test("只有合集没有视频时，不虚构默认视频", async () => {
  mockPlatforms([{ id: "qq", uri: "qqvideo://play?cid=show" }]);
  const { animes } = await searchDanmu(request);
  expect(animes).toEqual([]);
});
