# @rexnow/charts-universal

## 0.2.3

### Patch Changes

- 387e492: 修复 MediaRef 上报记录写入失败时榜单无法返回的问题。榜单和弹幕遇到上报记录读取错误时只跳过该条线索，写入错误也不影响已匹配的结果。

## 0.2.2

### Patch Changes

- 302124a: 新增插件专属图标并配置 jsDelivr `iconurl`。

## 0.2.1

### Patch Changes

- ac5b480: 优化优酷、芒果 TV、哔哩哔哩卡片副标题展示：不再展示“全 XX 集 / 更新至 XX 集”，改为展示一句话看点、主演/简介或评分与播放量。

## 0.2.0

### Minor Changes

- 446bcfd: 新增爱奇艺、优酷视频、芒果 TV、哔哩哔哩榜单支持，并在 MediaRef 未命中且 TMDB 搜索高置信命中时自动回流映射线索。
