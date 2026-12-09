import { providerDisplayNames } from "@rexnow/scraper-kit/provider-metadata";
import { z } from "./zod";

export enum MediaType {
  Movie = "movie",
  TV = "tv",
}

export const DEFAULT_COLOR_HEX = "ffffff";
export const DEFAULT_COLOR_INT = parseInt(DEFAULT_COLOR_HEX, 16);

export const PROVIDER_NAMES = providerDisplayNames;

export const searchDanmuParamsSchema = z.object({
  tmdbId: z.coerce.string().optional(),
  type: z
    .enum(["movie", "tv"])
    .transform((val) => val as MediaType)
    .catch(MediaType.Movie),
  title: z.coerce.string().optional(),
  seriesName: z.coerce.string().optional(),
  episodeName: z.coerce.string().optional(),
  season: z.coerce.number().optional(),
  airDate: z.coerce.string().optional(),
  episode: z.coerce.number().optional(),
  fuzzyMatch: z.enum(["always", "never", "auto"]).catch("auto").optional().default("auto"),
  qihooSearch: z.stringbool().catch(false).optional().default(false),
});

/** 「全部期」条目的 animeId 前缀：精确匹配不上的综艺合集，getDetail 时列出全部期让用户选。 */
export const ALL_EPISODES_ANIME_PREFIX = "all|";

export const EMPTY_ANIME_CONFIG = {
  ID: "__empty__",
  TITLE: "😭 未匹配到资源",
};
