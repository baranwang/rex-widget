# @rexnow/scraper-kit

## 0.0.4

### Patch Changes

- 3f85ab1: 修复豆瓣剧集链接默认播放首集导致的弹幕串集。优先展示各平台已确认的分集，全部未命中时提供手选列表，只有默认视频时标明集数未核实。保留爱奇艺跨季候选，并支持翻页查看腾讯视频和优酷的剧集。

## 0.0.3

### Patch Changes

- b13b368: 新增「显示点赞数」选项（默认关闭），可选 10 / 50 / 100 赞以上：高赞弹幕末尾显示点赞数，例如「终于上映啦 ♡274」，上万显示为「♡1.2万」。点赞数来自腾讯、B 站、爱奇艺、优酷、芒果的弹幕接口，人人视频没有点赞数不显示；同内容聚合成「× N」时取其中最大的点赞数。scraper-kit 的 `ProviderCommentItem` 新增可选的 `likeCount` 字段。
- b13b368: 爱奇艺分集只取请求的专辑，不再混入同系列其他季；跳过非正片（content_type 不是 1），集号优先用平台的 album_order。集号解析支持「第1集：标题」这种集号在开头的写法。
- b13b368: 腾讯综艺读完整列表：顺着 `next_page_context` 翻页；按年分章节的节目（如《毛雪汪》）按播出年份读对应章节，标题前带章节名。综艺分集带上播出日期，请求数有上限。
- b13b368: 爱奇艺（`publish_date`）和 B 站（`pub_time`，按北京时间）的综艺分集带上播出日期，请求里没有期号时也能按播出日期对上那一期。电视剧不带，避免一天两集时按日期挑出两集。
- b13b368: 综艺一期都对不上时，把 MediaRef 和豆瓣给的综艺合集列成「全部 N 期」条目，用户在详情里手动选是哪一期。scraper-kit 新增 `listAll` 匹配选项，分集带上 `variety` 标记。

## 0.0.2

### Patch Changes

- 3146553: 接入 MediaRef：先按 TMDB 季和集解析各平台合集和分集，解析不到再走豆瓣和模糊搜索；移除本地 TMDB 映射表和映射 agent，映射以 MediaRef 为准；移除弹幕繁简转换；生产产物加密。请求和报错日志遮掉 X-API-Key、Authorization、Cookie 请求头。
- Updated dependencies [3146553]
  - @rexnow/libs-fetch@0.0.2

## 0.0.1

### Patch Changes

- Updated dependencies [dc2b01d]
  - @rexnow/libs-fetch@0.0.1
  - @rexnow/libs-storage@0.0.1
