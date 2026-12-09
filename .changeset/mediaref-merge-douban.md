---
"@rexnow/danmu-universal": patch
---

MediaRef 命中后不再直接返回：补上豆瓣经 TMDB 精确对上、而 MediaRef 还没有的平台，按名字搜到的豆瓣条目和模糊搜索仍然跳过。线索上报带上按周固定的 task_id，由 MediaRef 在所有用户之间去重，被驳回的线索下周可以再交一次。
