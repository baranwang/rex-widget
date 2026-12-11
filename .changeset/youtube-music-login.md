---
"@rexnow/youtube-music": minor
---

新增「登录 YouTube Music」与「退出登录」模块操作：通过 rex-auth 统一登录服务用 Google 设备码授权，登录后优先于手动填写的 Cookie，access token 快过期时自动续期，授权失效时退回 Cookie 并提示重新登录。
