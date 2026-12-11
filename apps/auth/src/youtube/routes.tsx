import { Hono } from "hono";
import { jsxRenderer } from "hono/jsx-renderer";
import { renderSVG } from "uqr";
import { buildKvRedirect, parseRexKvCallback } from "../callback";
import type { Env } from "../env";
import { checkDeviceLogin, createDeviceLogin, refreshLoginToken, YoutubeLoginError } from "./client";
import { LoginPage } from "./page";

/** 插件读取登录令牌的 Widget.storage 键，与 apps/youtube-music 保持一致 */
export const LOGIN_TOKEN_KEY = "ytm:loginToken";

const DEVICE_CODE = /^[\w.~/+-]{10,512}$/;
const REFRESH_TOKEN = /^[\w.~/+-]{10,1024}$/;

interface JsonBody {
  deviceCode?: unknown;
  refreshToken?: unknown;
  callback?: unknown;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export const youtube = new Hono<{ Bindings: Env }>();

youtube.onError((err, c) => {
  if (err instanceof YoutubeLoginError) {
    // 插件靠 401 判断 refresh token 已失效、需要重新登录
    return c.json({ error: err.message, code: err.code }, err.code === "invalid_grant" ? 401 : 502);
  }
  console.error(err);
  return c.json({ error: "登录服务出错，请稍后重试" }, 500);
});

youtube.use("/api/*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
});

youtube.get("/", jsxRenderer(), (c) =>
  c.render(<LoginPage hasCallback={parseRexKvCallback(c.req.query("callback")) !== null} />),
);

youtube.post("/api/device", async (c) => {
  const login = await createDeviceLogin(c.env);
  return c.json({ ...login, svg: renderSVG(login.verificationUrl, { border: 2 }) });
});

youtube.post("/api/device/poll", async (c) => {
  const body = await c.req.json<JsonBody>().catch(() => ({}) as JsonBody);
  const callback = parseRexKvCallback(str(body.callback));
  if (!callback) {
    return c.json({ error: "缺少有效的 Rex 回调地址" }, 400);
  }
  const deviceCode = str(body.deviceCode);
  if (!DEVICE_CODE.test(deviceCode)) {
    return c.json({ error: "登录代码无效" }, 400);
  }
  const state = await checkDeviceLogin(c.env, deviceCode);
  if (state.status === "success") {
    return c.json({
      status: "success",
      redirect: buildKvRedirect(callback, { [LOGIN_TOKEN_KEY]: JSON.stringify(state.token) }),
    });
  }
  return c.json(state);
});

/** 插件定期调这里续期：client secret 只在 Worker 里，不下发给插件 */
youtube.post("/api/refresh", async (c) => {
  const body = await c.req.json<JsonBody>().catch(() => ({}) as JsonBody);
  const refreshToken = str(body.refreshToken);
  if (!REFRESH_TOKEN.test(refreshToken)) {
    return c.json({ error: "refresh token 无效" }, 400);
  }
  return c.json(await refreshLoginToken(c.env, refreshToken));
});
