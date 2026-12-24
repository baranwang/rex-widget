# @rexnow/danmu-universal

## 0.19.1

### Patch Changes

- 3f85ab1: 修复豆瓣剧集链接默认播放首集导致的弹幕串集。优先展示各平台已确认的分集，全部未命中时提供手选列表，只有默认视频时标明集数未核实。保留爱奇艺跨季候选，并支持翻页查看腾讯视频和优酷的剧集。
- 387e492: 修复 MediaRef 上报记录写入失败时榜单无法返回的问题。榜单和弹幕遇到上报记录读取错误时只跳过该条线索，写入错误也不影响已匹配的结果。
- Updated dependencies [3f85ab1]
  - @rexnow/scraper-kit@0.0.4

## 0.19.0

### Minor Changes

- b13b368: 新增「显示点赞数」选项（默认关闭），可选 10 / 50 / 100 赞以上：高赞弹幕末尾显示点赞数，例如「终于上映啦 ♡274」，上万显示为「♡1.2万」。点赞数来自腾讯、B 站、爱奇艺、优酷、芒果的弹幕接口，人人视频没有点赞数不显示；同内容聚合成「× N」时取其中最大的点赞数。scraper-kit 的 `ProviderCommentItem` 新增可选的 `likeCount` 字段。

### Patch Changes

- b13b368: 爱奇艺分集只取请求的专辑，不再混入同系列其他季；跳过非正片（content_type 不是 1），集号优先用平台的 album_order。集号解析支持「第1集：标题」这种集号在开头的写法。
- b13b368: MediaRef 命中后不再直接返回：补上豆瓣经 TMDB 精确对上、而 MediaRef 还没有的平台，按名字搜到的豆瓣条目和模糊搜索仍然跳过。线索上报带上按周固定的 task_id，由 MediaRef 在所有用户之间去重，被驳回的线索下周可以再交一次。
- b13b368: 综艺一期都对不上时，把 MediaRef 和豆瓣给的综艺合集列成「全部 N 期」条目，用户在详情里手动选是哪一期。scraper-kit 新增 `listAll` 匹配选项，分集带上 `variety` 标记。
- Updated dependencies [b13b368]
- Updated dependencies [b13b368]
- Updated dependencies [b13b368]
- Updated dependencies [b13b368]
- Updated dependencies [b13b368]
  - @rexnow/scraper-kit@0.0.3

## 0.18.3

### Patch Changes

- aa8dc5a: 修复 0.18.2 弹幕出不来（Rex 没有 setTimeout）；多季剧按片名搜到唯一命中的豆瓣条目时也上报线索。

## 0.18.2

### Patch Changes

- 50e9eb8: 修复线索不上报：去掉不可靠的集数核对；上报在返回弹幕前完成（最多等 2 秒）；只在提交成功后才记为已上报。

## 0.18.1

### Patch Changes

- b70b20c: 修复 0.18.0 在 Rex 中加载失败（encoding API missing）：运行时缺少 TextEncoder / TextDecoder 时补上 UTF-8 实现。

## 0.18.0

### Minor Changes

- 3146553: 接入 MediaRef：先按 TMDB 季和集解析各平台合集和分集，解析不到再走豆瓣和模糊搜索；移除本地 TMDB 映射表和映射 agent，映射以 MediaRef 为准；移除弹幕繁简转换；生产产物加密。请求和报错日志遮掉 X-API-Key、Authorization、Cookie 请求头。

### Patch Changes

- Updated dependencies [3146553]
  - @rexnow/scraper-kit@0.0.2
  - @rexnow/libs-fetch@0.0.2

## 0.17.8

### Patch Changes

- 65ea8a2: Add TMDB local mapping for 斗破苍穹.

## 0.17.7

### Patch Changes

- 94655c4: Add TMDB local mapping for 财神窦占龙.

## 0.17.6

### Patch Changes

- 8d50eca: Add TMDB local mapping for 尚公主.

## 0.17.5

### Patch Changes

- 4ec41a6: Keep numbered Tencent episodes whose titles contain 特别加长版.

## 0.17.4

### Patch Changes

- 9cd4553: Add TMDB local mapping for 镖人.

## 0.17.3

### Patch Changes

- 63f76c0: Add TMDB local mapping for 一人之下.

## 0.17.2

### Patch Changes

- 10aef3c: Add TMDB local mapping for 嫁金钗.

## 0.17.1

### Patch Changes

- 0390a96: Fix TV season matching so a stored episode id cannot pin every episode to one video.
- 74b3206: Add TMDB local mapping for 现在就出发.

## 0.17.0

### Minor Changes

- c0d96c8: 新增默认开启的「保留弹幕颜色」开关，适用于完整版和精简版。关闭后，弹幕统一显示为白色。

## 0.16.1

### Patch Changes

- bd5f91a: Add TMDB local mapping for 诛仙.
- 882f6c0: Add TMDB local mapping for 诛仙.

## 0.16.0

### Minor Changes

- dc2b01d: Rename Forward Widget to Rex: move packages to the `@rexnow` scope and rename Danmu Universe to Danmu Universal.

### Patch Changes

- Updated dependencies [dc2b01d]
  - @rexnow/libs-fetch@0.0.1
  - @rexnow/libs-storage@0.0.1
  - @rexnow/libs-utils@0.0.1
  - @rexnow/scraper-kit@0.0.1

## 0.15.8

### Patch Changes

- 7992d89: 改进综艺节目期数、上下篇、加更版本及播出日期的匹配，并补充 360 搜索和具体视频 ID 路由。

## 0.15.7

### Patch Changes

- b296d4a: Add TMDB local mapping for 斩神之凡尘神域.

## 0.15.6

### Patch Changes

- 5ca716a: Add TMDB local mappings for 灵笼 and 咒术回战, and ensure filtered dev runs build workspace dependencies first.
- 3c627cf: Add TMDB local mapping for 沧元图.

## 0.15.5

### Patch Changes

- 52c1932: Fix TMDB local mapping lookup for provider-level season, episode range, and episode offset mappings.
- f3e3a96: Add TMDB local mapping for 择天记.

## 0.15.4

### Patch Changes

- a3ff90d: Add TMDB local mapping for 妻子的浪漫旅行.

## 0.15.3

### Patch Changes

- 99426b0: 支持本地映射
- 99426b0: 移除关键词过滤

## 0.15.2

### Patch Changes

- b7bda01: Add workspace-private TMDB mapping kit integration, local-map package export, and workflow-backed mapping automation for danmu-universal.
- 4550285: Add TMDB local mapping for 将夜.

## 0.15.1

### Patch Changes

- e30c481: refactor: 优化简繁转换打包体积
  - 调整打包策略，通过 Tree Shaking 在 Lite 版本完全移除 opencc-js 依赖
  - 修正 package.json exports 配置，现在可以通过 `/lite` 子路径正确访问精简版

## 0.15.0

### Minor Changes

- 2a194ad: 新增弹幕内容繁简转换能力，默认关闭，仅在完整版中生效
  - 因简繁转换能力引用本地字典，导致代码体积增加，可能会增加内存消耗，如果没有此需要的，可以安装 lite 版本

## 0.14.3

### Patch Changes

- b69c89a: 修正腾讯视频剧集页码计算逻辑并更新测试用例

## 0.14.2

### Patch Changes

- 6ed9b75: 修复腾讯视频抢先看获取失败的问题

## 0.14.1

### Patch Changes

- 08eb8a3: 修复腾讯视频剧集分页加载失败的问题

## 0.14.0

### Minor Changes

- d787c78: Forward 已具备原生 Trakt，插件移除 Trakt 同步能力

## 0.13.2

### Patch Changes

- 7ff0151: 修复不支持 settimeout 的问题

## 0.13.1

### Patch Changes

- 16c00cd: trakt 同步增加幂等校验

## 0.13.0

### Minor Changes

- ba2dec5: 新增 Trakt 播放记录同步

## 0.12.0

### Minor Changes

- 9721040: 支持自定义豆瓣书影音档案评论

## 0.11.0

### Minor Changes

- 6e79974: 新增实验性功能：自动同步豆瓣观看状态。

  开启该功能后，播放电影时会自动标记为“看过”，播放剧集时会自动标记为“在看”。

## 0.10.1

### Patch Changes

- 6daa297: 修复未配置弹幕过滤时弹幕被全部过滤的问题

## 0.10.0

### Minor Changes

- 9ba3a4e: 新增弹幕内容过滤功能
- 9ba3a4e: 增加弹幕内容聚合开关

## 0.9.1

### Patch Changes

- cb0468f: 修复豆瓣解析错误的问题

## 0.9.0

### Minor Changes

- a1d4626: 重构媒体匹配逻辑

### Patch Changes

- a1d4626: 修复爱艺奇剧集数据解析错误的问题

## 0.8.0

### Minor Changes

- 6808b3a: 优化腾讯视频剧集搜索逻辑

### Patch Changes

- 157d0c5: 修复爱奇艺综艺获取数据失败的问题

## 0.7.0

### Minor Changes

- 4c71476: 新增 360 影视搜索功能（实验性）

## 0.6.1

### Patch Changes

- cf464fa: 修复芒果 TV 弹幕时间分片计算错误的问题

## 0.6.0

### Minor Changes

- a93cc6c: 增加芒果 TV 视频搜索能力

## 0.5.1

### Patch Changes

- 7c2bba8: 修复优酷在 1.3.7 之后的版本请求加载错误的问题

## 0.5.0

### Minor Changes

- 5746cb7: 优化缓存策略
- 5746cb7: 优化黑名单过滤逻辑

## 0.4.0

### Minor Changes

- 01e469e: 新增未匹配到资源提示开关

## 0.3.1

### Patch Changes

- 896f9d3: 修正开发环境下的动漫标题配置

## 0.3.0

### Minor Changes

- 7c3a5bb: 人人视频新增弹幕模式选择，支持精选弹幕模式

## 0.2.1

### Patch Changes

- a5c0a71: 增加未匹配到资源提示
- 4bbabb6: 修复爱奇艺 emoji 表情未解析的问题

## 0.2.0

### Minor Changes

- 3dfe79c: 新增人人视频弹幕搜索功能

## 0.1.1

### Patch Changes

- 8659042: 修复爱奇艺部分剧集数据解析失败的问题

## 0.1.0

### Minor Changes

- 5dd0e5b: 增加模糊匹配功能，优化豆瓣信息搜索逻辑

## 0.0.16

### Patch Changes

- 51e4790: 修复弹幕加载失败的问题

## 0.0.15

### Patch Changes

- 26025cc: 修复剧集 IMDB 识别错误的问题

## 0.0.14

### Patch Changes

- 46a8a7b: 修复多季剧集匹配错误的问题

## 0.0.13

### Patch Changes

- 2177622: 修复爱艺奇电影数据加载失败的问题

## 0.0.12

### Patch Changes

- 0fed184: 恢复弹幕中的 CID 字段

## 0.0.7

### Patch Changes

- c0cf87d: 修复优酷陈年老剧数据格式不同的兼容性问题

## 0.0.6

### Patch Changes

- 3f0c1ff: 更新优酷抓取器以支持指定集数的获取，并优化分页逻辑

## 0.0.5

### Patch Changes

- e76afad: 将 Bilibili 抓取器中的评论 ID 转换为字符串格式
- be4d9b2: 优化弹幕处理逻辑，调整各个抓取器的评论获取方式
- fe7dcd8: 修复优酷弹幕加载失败的问题

## 0.0.4

### Patch Changes

- 132ba25: 优化 ID 取值逻辑，增强插件的稳定性

## 0.0.3

### Patch Changes

- b17e26a: 增强存储解析错误处理，调整测试用例以适应新逻辑
- b17e26a: 优化抓取器逻辑，更新腾讯和哔哩哔哩抓取器的 ID 处理方式

## 0.0.2

### Patch Changes

- edb0a63: 增强存储清理逻辑并添加错误处理

## 0.0.1

### Patch Changes

- f360362: 修复哔哩哔哩弹幕加载失败的问题
