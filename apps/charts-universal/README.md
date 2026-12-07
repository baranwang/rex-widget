# 通用榜单

[![Rex Widget](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Funpkg.com%2F%40rexnow%2Fcharts-universal%2Fpackage.json&query=%24.version&prefix=%E9%80%9A%E7%94%A8%E6%A6%9C%E5%8D%95%20v&style=flat-square&label=Rex%20Widget&labelColor=black)](https://rexnow.tv/widget/?url=https://unpkg.com/@rexnow/charts-universal)

汇总主流视频平台热门榜单的 Rex 插件，优先通过 MediaRef 按平台作品 ID 精确反查 TMDB 条目，未命中时自动回退到 TMDB 标题匹配。

## 支持平台

- **腾讯视频**：全站热搜总榜，以及电视剧、电影、综艺、动漫、纪录片、少儿等频道的热播榜、飙升榜、热搜榜及分类榜单（支持频道与榜单动态联动、翻页）
- 更多平台（优酷、爱奇艺、芒果 TV、哔哩哔哩）陆续接入中

## 全局配置

| 参数                   | 说明                                                                   | 默认值 |
| ---------------------- | ---------------------------------------------------------------------- | ------ |
| 跳过未匹配 TMDB 的条目 | 开启后仅展示成功匹配到 TMDB 的条目；关闭后未匹配条目以平台信息保留展示 | 开启   |
| MediaRef API Key       | 留空使用内置 key；填写后改用自己的 key                                 | 空     |
