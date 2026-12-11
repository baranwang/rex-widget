# @rexnow/auth

Rex 插件的统一登录服务，部署在 Cloudflare Workers（Hono）。每个需要登录的插件占一个二级路径，Worker 只负责完成登录，然后把结果写回 Rex，自己不保存任何 Cookie。

## 工作方式

1. 插件在 `globalActions` 里调用 `Widget.openWebView({ url: "https://rex-auth.baran.wang/<插件>" })`（Rex 引擎 0.1.0+）。
2. Rex 自动给网址附带 `callback`，指向写入该插件 `Widget.storage` 的地址（`rex://module-kv?id=...`，tvOS 为局域网 `http://<电视 IP>:<端口>/kv?...`）。
3. 登录页完成登录后，由 Worker 校验 `callback` 并拼出跳转地址，页面顶层跳转回去，Rex 把键值写进插件存储。

`callback` 只接受 Rex 的 KV 回调地址（见 `src/callback.ts`），其他地址一律拒绝，防止登录结果被带到第三方站点。

## 已接入

| 路径       | 插件                 | 写入的存储键                                           |
| ---------- | -------------------- | ------------------------------------------------------ |
| `/netease` | `apps/netease-music` | `ncm:loginCookie`（只含 `MUSIC_U`、`__csrf`、`NMTID`） |

网易云支持扫码登录（eapi，复用 `apps/netease-music` 的加密代码）和手机验证码登录（weapi）。发验证码接口按 IP 限流（`SMS_RATE_LIMIT`，每分钟 5 次）。

## 开发与部署

```sh
pnpm --filter @rexnow/auth dev        # cf dev：Worker 跑在 workerd 里，页面脚本和样式由 Vite 热更新
pnpm --filter @rexnow/auth test
pnpm --filter @rexnow/auth typecheck  # Worker 和浏览器端两份 tsconfig
pnpm --filter @rexnow/auth build      # cf build：产物在 .cloudflare/output/v1
pnpm --filter @rexnow/auth deploy     # cf deploy：构建并部署到 cloudflare.config.ts 里的自定义域名
```
