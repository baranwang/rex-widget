import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "rex-auth",
    entrypoint: "src/index.ts",
    compatibilityDate: "2026-12-01",
    observability: { enabled: true },
    domains: ["rex-auth.baran.wang"],
    env: {
      // 防止发验证码接口被拿来刷短信
      SMS_RATE_LIMIT: bindings.rateLimit({ namespace: "2001", simple: { limit: 5, period: 60 } }),
      // YouTube Music 登录用的 Google OAuth 客户端；线上用 Worker Secret，本地开发读 .dev.vars
      YOUTUBE_CLIENT_ID: bindings.secret(),
      YOUTUBE_CLIENT_SECRET: bindings.secret(),
    },
  },
});
