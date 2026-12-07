import { z } from "../../libs/zod";

export const mgtvPiankuDocSchema = z.looseObject({
  clipId: z.union([z.string(), z.number()]).transform((v) => String(v)),
  title: z.string().optional().default(""),
  subtitle: z.string().optional().default(""),
  story: z.string().optional().default(""),
  img: z.string().optional().default(""),
  imgUrlH: z.string().optional().default(""),
  imgV: z.string().optional().default(""),
  updateInfo: z.string().optional().default(""),
  year: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v == null ? "" : String(v))),
  kind: z.array(z.string()).optional().default([]),
  rightCorner: z
    .looseObject({
      text: z.string().optional(),
    })
    .optional(),
});

export type MgtvPiankuDoc = z.infer<typeof mgtvPiankuDocSchema>;

export const mgtvPiankuResponseSchema = z.looseObject({
  code: z.number().optional(),
  msg: z.string().optional(),
  data: z
    .looseObject({
      hasMore: z.boolean().optional(),
      totalHits: z.number().optional(),
      hitDocs: z.array(mgtvPiankuDocSchema).optional().default([]),
    })
    .optional(),
});

export const mgtvDynamicItemSchema = z.looseObject({
  jumpId: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v == null ? "" : String(v))),
  jumpKind: z.union([z.string(), z.number()]).optional(),
  name: z.string().optional().default(""),
  subName: z.string().optional().default(""),
  updateInfo: z.string().optional().default(""),
  imageV: z.string().optional().default(""),
  imageH: z.string().optional().default(""),
  imageNew: z.string().optional().default(""),
  videoUrl: z.string().optional().default(""),
});

export type MgtvDynamicItem = z.infer<typeof mgtvDynamicItemSchema>;

const mgtvDynamicDslSchema = z.looseObject({
  data: z
    .looseObject({
      title: z.string().optional(),
      items: z.array(mgtvDynamicItemSchema).optional().default([]),
    })
    .optional(),
});

const mgtvDynamicModuleSchema = z.looseObject({
  moduleTitle: z.string().optional().default(""),
  DSLList: z.array(mgtvDynamicDslSchema).optional().default([]),
});

export const mgtvDynamicChannelResponseSchema = z.looseObject({
  code: z.number().optional(),
  msg: z.string().optional(),
  data: z.array(mgtvDynamicModuleSchema).optional().default([]),
});
