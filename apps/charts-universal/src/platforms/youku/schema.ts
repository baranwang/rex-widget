import { z } from "../../libs/zod";

const youkuTagSchema = z.looseObject({
  uiType: z.number().optional(),
  text: z
    .looseObject({
      title: z.string().optional(),
    })
    .optional(),
});

const youkuBillboardItemDataSchema = z.looseObject({
  title: z.string().optional().default(""),
  subtitle: z.string().optional().default(""),
  desc: z.string().optional().default(""),
  summary: z.string().optional().default(""),
  img: z.string().optional().default(""),
  hImg: z.string().optional().default(""),
  tags: z.array(youkuTagSchema).optional().default([]),
  trackShow: z
    .looseObject({
      id: z.string().optional(),
    })
    .optional(),
  action: z
    .looseObject({
      type: z.string().optional(),
      value: z.string().optional(),
    })
    .optional(),
  topLeftMark: z
    .looseObject({
      text: z
        .looseObject({
          title: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export const youkuBillboardItemNodeSchema = z.looseObject({
  id: z.union([z.number(), z.string()]).optional(),
  level: z.number().optional(),
  data: youkuBillboardItemDataSchema.optional(),
});

export type YoukuBillboardItemNode = z.infer<typeof youkuBillboardItemNodeSchema>;

export const youkuBillboardSessionSchema = z.looseObject({
  subIndex: z.number().optional(),
  level: z.number().optional(),
  index: z.number().optional(),
  pageId: z.number().optional(),
  id: z.number().optional(),
  scene: z.string().optional(),
  spmA: z.string().optional(),
  spmB: z.string().optional(),
  spmC: z.string().optional(),
  pageName: z.string().optional(),
});

export type YoukuBillboardSession = z.infer<typeof youkuBillboardSessionSchema>;

const youkuGridNodeSchema = z.looseObject({
  more: z.boolean().optional(),
  typeName: z.string().optional(),
  data: z
    .looseObject({
      session: youkuBillboardSessionSchema.optional(),
    })
    .optional(),
  nodes: z.array(youkuBillboardItemNodeSchema).optional().default([]),
});

export type YoukuGridNode = z.infer<typeof youkuGridNodeSchema>;

const youkuGatewayPayloadSchema = z.looseObject({
  more: z.boolean().optional(),
  data: z
    .looseObject({
      session: youkuBillboardSessionSchema.optional(),
    })
    .optional(),
  nodes: z.array(z.unknown()).optional().default([]),
});

export const youkuGatewayResponseSchema = z.looseObject({
  ret: z.array(z.string()).optional().default([]),
  data: z
    .looseObject({
      "2019041100": z
        .looseObject({
          data: youkuGatewayPayloadSchema.optional(),
        })
        .optional(),
    })
    .optional(),
});

export type YoukuGatewayResponse = z.infer<typeof youkuGatewayResponseSchema>;

export function extractYoukuGridNode(response: YoukuGatewayResponse, page: number): YoukuGridNode | null {
  const root = response.data?.["2019041100"]?.data;
  if (!root) return null;

  if (page > 1) {
    const parsed = youkuGridNodeSchema.safeParse(root);
    return parsed.success ? parsed.data : null;
  }

  // Page 1 响应层级为 root -> level0(精选页面) -> level1(抽屉) -> level2(KU_FLIX_V_GRID_BILLOARD_COMPONENT)
  const queue: unknown[] = [...(root.nodes ?? [])];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    const record = current as Record<string, unknown>;
    if (record.typeName === "KU_FLIX_V_GRID_BILLOARD_COMPONENT") {
      const parsed = youkuGridNodeSchema.safeParse(record);
      return parsed.success ? parsed.data : null;
    }
    if (Array.isArray(record.nodes)) {
      for (const child of record.nodes) {
        queue.push(child);
      }
    }
  }

  return null;
}
