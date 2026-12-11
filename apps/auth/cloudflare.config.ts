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
    },
  },
});
