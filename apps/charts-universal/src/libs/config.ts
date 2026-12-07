import { z } from "./zod";

const globalConfigSchema = z
  .object({
    language: z.string().trim().catch("zh-CN"),
    "global.tmdb.skipUnmatched": z
      .enum(["true", "false"])
      .catch("true")
      .transform((value) => value === "true"),
    "global.mediaRef.apiKey": z.string().trim().catch(""),
  })
  .transform((value) => ({
    language: value.language || "zh-CN",
    skipUnmatched: value["global.tmdb.skipUnmatched"],
    // 用户没填就用构建时注入的默认 key（仓库 secret MEDIAREF_API_KEY）。
    mediaRefApiKey: value["global.mediaRef.apiKey"] || process.env.MEDIAREF_API_KEY || "",
  }));

export type GlobalConfig = z.infer<typeof globalConfigSchema>;

export function parseGlobalConfig(params: Record<string, unknown>): GlobalConfig {
  return globalConfigSchema.parse(params);
}

export function parsePage(page?: string | number): number {
  const num = Number(page ?? 1);
  if (!Number.isSafeInteger(num) || num < 1) {
    return 1;
  }
  return num;
}
