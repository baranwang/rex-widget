import { compact } from "es-toolkit";
import { DEFAULT_COLOR_HEX, DEFAULT_COLOR_INT, safeJsonParseWithZod, z } from "../../runtime";
import { CommentMode, providerCommentItemSchema } from "../base";

export const tencentIdSchema = z.object({
  cid: z.string(),
  vid: z.string().optional(),
});

export type TencentId = z.infer<typeof tencentIdSchema>;

const tencentEpisodeSchema = z.object({
  vid: z.string().refine((val) => !!val),
  is_trailer: z.string().refine((val) => val !== "1"),
  title: z.string(),
  union_title: z.string().optional(),
  /** 形如 "2024-10-28 00:00:00" */
  publish_date: z.string().optional(),
});

/** 列表里指向另一个章节（或同系列其他季）的条目：没有 vid，带自己的 page_context。 */
const tencentChapterSchema = z
  .object({
    page_context: z.string().min(1),
    title: z.string(),
    selected: z.unknown().optional(),
    vid: z.string().optional(),
  })
  .refine((item) => !item.vid);

export type TencentChapter = z.infer<typeof tencentChapterSchema>;

export const isTencentTruthy = (value: unknown) => value === true || value === 1 || value === "true" || value === "1";

export const tencentEpisodeResultSchema = z
  .object({
    data: z.object({
      module_list_datas: z.array(
        z.object({
          module_datas: z.array(
            z.object({
              module_params: z.record(z.string(), z.unknown()).optional(),
              item_data_lists: z.object({
                item_datas: z.array(z.object({ item_params: z.unknown() })),
              }),
            }),
          ),
        }),
      ),
    }),
  })
  .transform((v) => {
    const mod = v.data.module_list_datas?.[0]?.module_datas?.[0];
    const params = mod?.item_data_lists.item_datas.map((item) => item.item_params) ?? [];
    const moduleParams = mod?.module_params ?? {};
    return {
      items: compact(params.map((item) => tencentEpisodeSchema.safeParse(item).data ?? null)),
      chapters: compact(params.map((item) => tencentChapterSchema.safeParse(item).data ?? null)),
      // 接口给的是字符串 "true" / "false"。
      hasNext: isTencentTruthy(moduleParams.has_next),
      nextPageContext: typeof moduleParams.next_page_context === "string" ? moduleParams.next_page_context : "",
    };
  });

export const tencentSegmentIndexSchema = z.object({
  segment_index: z.record(
    z.string(),
    z.object({
      segment_name: z.string(),
    }),
  ),
});

const tencentCommentItemSchema = z
  .object({
    id: z.string(),
    content: z.string(),
    up_count: z.unknown().optional(),
    time_offset: z.coerce.number().transform((v) => v / 1000),
    content_style: z
      .string()
      .nullish()
      .transform((v) => {
        return safeJsonParseWithZod(
          v ?? "{}",
          z
            .object({
              color: z.string().optional().default(DEFAULT_COLOR_HEX),
              position: z.number().optional().default(1),
              gradient_colors: z.array(z.string()).optional(),
            })
            .transform((v) => {
              // -- 模式计算 --
              let mode = CommentMode.SCROLL;
              if (v.position === 2) {
                mode = CommentMode.TOP;
              } else if (v.position === 3) {
                mode = CommentMode.BOTTOM;
              }
              // -- 颜色计算 --
              // 优先使用 color 字段，如果没有则为默认白色
              let finalColor = v.color ? parseInt(v.color, 16) : DEFAULT_COLOR_INT;
              if (finalColor === DEFAULT_COLOR_INT && v.gradient_colors?.length) {
                // 如果颜色是白色，且有渐变色，则使用渐变色，计算一个平均色
                finalColor =
                  v.gradient_colors.reduce((acc, color) => acc + parseInt(color, 16), 0) / v.gradient_colors.length;
              }
              return {
                mode,
                color: finalColor,
              };
            }),
        );
      }),
  })
  .transform((v) => {
    return (
      providerCommentItemSchema.safeParse({
        id: v.id,
        timestamp: v.time_offset,
        mode: v.content_style?.mode,
        color: v.content_style?.color,
        content: v.content,
        likeCount: v.up_count,
      }).data ?? null
    );
  });

export const tencentSegmentSchema = z.object({
  barrage_list: z
    .array(z.unknown().transform((v) => tencentCommentItemSchema.safeParse(v).data ?? null))
    .transform((v) => v.filter((v) => v !== null)),
});

export type TencentSegmentIndex = z.infer<typeof tencentSegmentIndexSchema>;
