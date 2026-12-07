import { z } from "../../libs/zod";

export const bilibiliRankItemSchema = z.looseObject({
  season_id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  title: z.string().optional().default(""),
  cover: z.string().optional().default(""),
  ss_horizontal_cover: z.string().optional().default(""),
  desc: z.string().optional().default(""),
  badge: z.string().optional().default(""),
  rating: z.string().optional().default(""),
  rank: z.number().optional(),
  icon_font: z
    .looseObject({
      text: z.string().optional(),
    })
    .optional(),
  stat: z
    .looseObject({
      view: z.number().optional(),
      follow: z.number().optional(),
    })
    .optional(),
  new_ep: z
    .looseObject({
      cover: z.string().optional(),
      index_show: z.string().optional(),
    })
    .optional(),
});

export type BilibiliRankItem = z.infer<typeof bilibiliRankItemSchema>;

export const bilibiliRankResponseSchema = z.looseObject({
  code: z.number().optional(),
  message: z.string().optional(),
  data: z
    .looseObject({
      list: z.array(bilibiliRankItemSchema).optional().default([]),
    })
    .optional(),
});

export const bilibiliIndexItemSchema = z.looseObject({
  season_id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  title: z.string().optional().default(""),
  subTitle: z.string().optional().default(""),
  cover: z.string().optional().default(""),
  badge: z.string().optional().default(""),
  index_show: z.string().optional().default(""),
  order: z.string().optional().default(""),
  score: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v == null ? "" : String(v))),
  first_ep: z
    .looseObject({
      cover: z.string().optional(),
    })
    .optional(),
});

export type BilibiliIndexItem = z.infer<typeof bilibiliIndexItemSchema>;

export const bilibiliIndexResponseSchema = z.looseObject({
  code: z.number().optional(),
  message: z.string().optional(),
  data: z
    .looseObject({
      has_next: z.number().optional(),
      num: z.number().optional(),
      size: z.number().optional(),
      total: z.number().optional(),
      list: z.array(bilibiliIndexItemSchema).optional().default([]),
    })
    .optional(),
});
