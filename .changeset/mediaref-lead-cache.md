---
"@rexnow/charts-universal": patch
"@rexnow/danmu-universal": patch
---

修复 MediaRef 上报记录写入失败时榜单无法返回的问题。榜单和弹幕遇到上报记录读取错误时只跳过该条线索，写入错误也不影响已匹配的结果。
