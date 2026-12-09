---
"@rexnow/scraper-kit": patch
"@rexnow/danmu-universal": patch
---

爱奇艺分集只取请求的专辑，不再混入同系列其他季；跳过非正片（content_type 不是 1），集号优先用平台的 album_order。集号解析支持「第1集：标题」这种集号在开头的写法。
