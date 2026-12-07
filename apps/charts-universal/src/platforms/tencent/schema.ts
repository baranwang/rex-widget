import { safeJsonParse } from "@rexnow/libs-utils";
import { compact } from "es-toolkit";
import { z } from "../../libs/zod";

export const tencentFlipInfoSchema = z.object({
  page_strategy_id: z.string().optional().default(""),
  page_module_id: z.string().optional().default(""),
  module_strategy_id: z.record(z.string(), z.unknown()).optional().default({}),
  sub_module_id: z.string().optional().default(""),
  flip_params: z.record(z.string(), z.string()).optional().default({}),
  relace_children_key: z.array(z.string()).optional().default([]),
});

export type TencentFlipInfo = z.infer<typeof tencentFlipInfoSchema>;

export const tencentMultiTabItemSchema = z
  .object({
    tab_name: z.string(),
    tab_type: z.string(),
    tab_mvl_sub_mod_id: z.string().optional(),
    tab_vl_data_src: z.string().optional(),
    rank_channel_id: z.string().optional(),
    rank_name: z.string().optional(),
    rank_page_size: z.string().optional(),
    is_recommend_type: z.string().optional(),
  })
  .passthrough();

export type TencentMultiTabItem = z.infer<typeof tencentMultiTabItemSchema>;

const tencentCardItemParamsSchema = z
  .object({
    cid: z.string().optional(),
    item_id: z.string().optional(),
    title: z.string().optional(),
    mz_title: z.string().optional(),
    priority_title: z.string().optional(),
    sub_title: z.string().optional(),
    mz_sub_title: z.string().optional(),
    rec_subtitle: z.string().optional(),
    rec_normal_reason: z.string().optional(),
    image_url: z.string().optional(),
    ready_image_url: z.string().optional(),
    image_url_vertical: z.string().optional(),
    rank_num: z.string().optional(),
    publish_date: z.string().optional(),
    type: z.string().optional(),
    media_firstid: z.string().optional(),
    main_genre: z.string().optional(),
    topic_label: z.string().optional(),
  })
  .passthrough();

export type TencentCardItemParams = z.infer<typeof tencentCardItemParamsSchema>;

const tencentCardSchema = z.object({
  id: z.string().optional(),
  type: z.string().optional(),
  params: z.record(z.string(), z.string()).optional().default({}),
  flip_infos: z.record(z.string(), tencentFlipInfoSchema).optional(),
  children_list: z
    .record(
      z.string(),
      z.object({
        cards: z
          .array(
            z
              .object({
                params: z.unknown().transform((v) => tencentCardItemParamsSchema.safeParse(v).data ?? null),
              })
              .transform((v) => v.params),
          )
          .transform((v) => compact(v))
          .optional()
          .default([]),
      }),
    )
    .optional(),
});

export interface TencentShelfMeta {
  flipInfo: TencentFlipInfo;
  tabs: TencentMultiTabItem[];
}

export const tencentGetPageResponseSchema = z
  .object({
    ret: z.number().optional(),
    data: z
      .object({
        CardList: z.array(tencentCardSchema).optional().default([]),
      })
      .optional(),
  })
  .transform((res): TencentShelfMeta | null => {
    const cards = res.data?.CardList ?? [];
    for (const card of cards) {
      const multiTabRaw = card.params.multi_tab;
      const flipInfo = card.flip_infos?.change;
      if (!multiTabRaw || !flipInfo) continue;

      const parsedTabs = safeJsonParse<unknown[]>(multiTabRaw);
      if (!Array.isArray(parsedTabs)) continue;

      const tabs = compact(parsedTabs.map((item) => tencentMultiTabItemSchema.safeParse(item).data ?? null));
      if (tabs.length) {
        return { flipInfo, tabs };
      }
    }
    return null;
  });

export const tencentGetCardResponseSchema = z
  .object({
    ret: z.number().optional(),
    data: z
      .object({
        card: tencentCardSchema.optional(),
      })
      .optional(),
  })
  .transform((res) => ({
    items: res.data?.card?.children_list?.list?.cards ?? [],
    nextFlipInfo: res.data?.card?.flip_infos?.change,
  }));

const tencentHotSearchItemSchema = z.object({
  Query: z.string().optional().default(""),
  ID: z.string().optional().default(""),
  SecondTitle: z.string().optional().default(""),
  HzImgURL: z.string().optional().default(""),
  VideoType: z.coerce.string().optional().default(""),
  HotLevel: z.number().optional(),
});

export type TencentHotSearchItem = z.infer<typeof tencentHotSearchItemSchema>;

export const tencentHotSearchResponseSchema = z
  .object({
    data: z
      .object({
        ErrCode: z.number().optional(),
        Results: z
          .array(
            z.object({
              ChannelID: z.coerce.string().optional(),
              ChannelName: z.string().optional(),
              Result: z
                .object({
                  TotalNum: z.number().optional(),
                  ListInfo: z.array(tencentHotSearchItemSchema).optional().default([]),
                })
                .optional(),
            }),
          )
          .optional()
          .default([]),
      })
      .optional(),
  })
  .transform((res) => res.data?.Results?.[0]?.Result?.ListInfo ?? []);
