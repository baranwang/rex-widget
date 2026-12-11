---
"@rexnow/netease-music": minor
---

支持扫码 / 验证码登录：模块设置的「模块操作」新增「登录网易云音乐」和「退出登录」（需 Rex 引擎 0.1.0+）。登录页由统一登录 Worker（apps/auth）提供，登录后 Cookie 通过 rex://module-kv 直接写回模块存储，优先于手动填写的 Cookie；不支持 0.1.0 的客户端仍可手动填写 Cookie。
