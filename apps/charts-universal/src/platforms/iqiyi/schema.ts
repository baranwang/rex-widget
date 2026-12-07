import { z } from "../../libs/zod";

const iqiyiRankItemSchema = z.object({
  title: z.string().optional().default(""),
  img: z.string().optional().default(""),
  imageCover: z.string().optional().default(""),
  desc: z.string().optional().default(""),
  tags: z.string().optional().default(""),
  promptDesc: z.string().optional().default(""),
  recIndex: z.string().optional().default(""),
  badgeIndex: z.string().optional().default(""),
  aid: z.coerce.string().optional().default(""),
  id: z.coerce.string().optional().default(""),
  tvid: z.coerce.string().optional().default(""),
  order: z.coerce.number().optional(),
  channelId: z.coerce.number().optional(),
});

export type IqiyiRankItem = z.infer<typeof iqiyiRankItemSchema>;

export const iqiyiRankListResponseSchema = z
  .object({
    code: z.coerce.string().optional(),
    data: z
      .object({
        items: z
          .array(
            z.object({
              name: z.string().optional(),
              subCardTitle: z.string().optional(),
              contents: z.array(iqiyiRankItemSchema).optional().default([]),
            }),
          )
          .optional()
          .default([]),
      })
      .optional(),
  })
  .transform((res) => res.data?.items?.[0]?.contents ?? []);
