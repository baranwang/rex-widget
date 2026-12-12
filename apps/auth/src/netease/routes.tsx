import { Hono } from "hono";
import { jsxRenderer } from "hono/jsx-renderer";
import { renderSVG } from "uqr";
import { buildKvRedirect, parseRexKvCallback } from "../callback";
import type { Env } from "../env";
import { checkQrLogin, createQrLogin, NeteaseLoginError } from "./client";
import { LoginPage } from "./page";

/** 插件读取登录 Cookie 的 Widget.storage 键，与 apps/netease-music 保持一致 */
export const LOGIN_COOKIE_KEY = "ncm:loginCookie";

const QR_KEY = /^[\w-]{8,64}$/;

export const netease = new Hono<{ Bindings: Env }>();

netease.onError((err, c) => {
  if (err instanceof NeteaseLoginError) {
    return c.json({ error: err.message, code: err.code }, 502);
  }
  console.error(err);
  return c.json({ error: "登录服务出错，请稍后重试" }, 500);
});

netease.use("/api/*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
});

netease.get("/", jsxRenderer(), (c) =>
  c.render(<LoginPage hasCallback={parseRexKvCallback(c.req.query("callback")) !== null} />),
);

netease.post("/api/qr", async (c) => {
  const { key, url } = await createQrLogin();
  return c.json({ key, svg: renderSVG(url, { border: 2 }) });
});

netease.get("/api/qr/:key", async (c) => {
  const callback = parseRexKvCallback(c.req.query("callback"));
  if (!callback) {
    return c.json({ error: "缺少有效的 Rex 回调地址" }, 400);
  }
  const key = c.req.param("key");
  if (!QR_KEY.test(key)) {
    return c.json({ error: "二维码 key 无效" }, 400);
  }
  const state = await checkQrLogin(key);
  if (state.status === "success") {
    return c.json({ status: "success", redirect: buildKvRedirect(callback, { [LOGIN_COOKIE_KEY]: state.cookie }) });
  }
  return c.json(state);
});
