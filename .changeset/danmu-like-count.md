---
"@rexnow/scraper-kit": patch
"@rexnow/danmu-universal": minor
---

新增「显示点赞数」选项（默认关闭），可选 10 / 50 / 100 赞以上：高赞弹幕末尾显示点赞数，例如「终于上映啦 ♡274」，上万显示为「♡1.2万」。点赞数来自腾讯、B 站、爱奇艺、优酷、芒果的弹幕接口，人人视频没有点赞数不显示；同内容聚合成「× N」时取其中最大的点赞数。scraper-kit 的 `ProviderCommentItem` 新增可选的 `likeCount` 字段。
