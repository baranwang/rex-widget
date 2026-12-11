import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { Env } from "./env";
import { netease } from "./netease/routes";

const app = new Hono<{ Bindings: Env }>();

app.use(secureHeaders());

app.get("/", (c) => c.text("Rex 插件统一登录服务"));

app.route("/netease", netease);

export default app;
