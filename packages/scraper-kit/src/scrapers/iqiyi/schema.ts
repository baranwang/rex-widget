import { compact } from "es-toolkit";
import { DEFAULT_COLOR_HEX, z } from "../../runtime";
import { providerCommentItemSchema } from "../base";

export const iqiyiIdSchema = z.object({
  /** 用于展开专辑分集的 entity_id / tv_id */
  entityId: z.string(),
  /** 已经确定的具体分集 entity_id / tv_id */
  episodeId: z.string().optional(),
});

export type IqiyiId = z.infer<typeof iqiyiIdSchema>;

const idLike = z.union([z.number(), z.string()]);

const iqiyiEpisodeTabDataVideoSchema = z
  .object({
    page_url: z.string().nullish(),
    /** 分集的 tvId */
    qipu_id: idLike.optional(),
    short_display_name: z.string().optional(),
    title: z.string(),
    mark_type_show: z.int().optional(),
    /** 1 是正片，3 是预告 */
    content_type: idLike.optional(),
    /** 平台给的集号 */
    album_order: idLike.optional(),
    /** 上线日期，形如 "20170401" */
    publish_date: idLike.optional(),
  })
  .transform((v) => {
    const videoId = v.page_url?.match(/v_(\S+)\.html/)?.[1] ?? "";
    const date = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v.publish_date ?? ""));
    return {
      ...v,
      videoId,
      airDate: date ? `${date[1]}-${date[2]}-${date[3]}` : undefined,
      tvId: v.qipu_id === undefined ? undefined : String(v.qipu_id),
    };
  });

export type IqiyiEpisodeVideo = z.infer<typeof iqiyiEpisodeTabDataVideoSchema>;

/** 一个专辑的分集。lw 接口会把同系列其他专辑（其他季、其他年份）的分组一起返回，`entityId` 是专辑 ID。 */
export type IqiyiEpisodeGroup = { entityId?: string; videos: IqiyiEpisodeVideo[] };

const safeParseVideo = (data: unknown) => {
  const result = iqiyiEpisodeTabDataVideoSchema.safeParse(data);
  if (!result.success) {
    // console.warn("爱奇艺: 解析分集数据不符合预期，跳过:", z.prettifyError(result.error), data);
    return null;
  }
  return result.data;
};

const toGroupEntityId = (v: unknown) => (typeof v === "number" || typeof v === "string" ? String(v) : undefined);

const iqiyiTvTabSchema = z.object({
  bk_id: z.literal("selector_bk"),
  bk_type: z.literal("album_episodes"),
  data: z.object({
    data: z.array(
      z.unknown().transform((v): IqiyiEpisodeGroup | null => {
        // shortcut: videos 是签名 URL 的分组（长剧）解析不了，直接跳过；要支持时照 media-ref 再请求一次。
        const group = z
          .object({
            entity_id: z.unknown(),
            videos: z.object({
              feature_paged: z.record(z.string(), z.array(z.unknown())),
              page_keys: z.array(z.string()).optional(),
            }),
          })
          .safeParse(v).data;
        if (!group) return null;
        const { feature_paged: paged, page_keys: pageKeys } = group.videos;
        return {
          entityId: toGroupEntityId(group.entity_id),
          videos: compact((pageKeys ?? Object.keys(paged)).flatMap((key) => (paged[key] ?? []).map(safeParseVideo))),
        };
      }),
    ),
  }),
});

const iqiyiVarietyShowTabSchema = z.object({
  bk_id: z.literal("source_selector_bk"),
  bk_type: z.literal("video_list"),
  data: z.object({
    data: z.array(
      z.unknown().transform((v): IqiyiEpisodeGroup | null => {
        const parsed = z
          .object({
            entity_id: z.unknown(),
            videos: z.array(
              z.unknown().transform((item) => {
                return (
                  z
                    .object({
                      data: z.array(z.unknown()),
                    })
                    .safeParse(item).data ?? null
                );
              }),
            ),
          })
          .safeParse(v);

        if (!parsed.success) return null;

        const list: IqiyiEpisodeVideo[] = [];
        for (const row of parsed.data.videos) {
          if (!row) continue;
          for (const item of row.data) {
            const d = safeParseVideo(item);
            if (d) list.push(d);
          }
        }
        return { entityId: toGroupEntityId(parsed.data.entity_id), videos: list };
      }),
    ),
  }),
});

const iqiyiMovieTabSchema = z.object({
  bk_id: z.literal("film_feature_bk"),
  bk_type: z.literal("video_list"),
  data: z.object({
    data: z
      .object({
        videos: z.array(z.unknown()),
      })
      .transform((v): IqiyiEpisodeGroup[] => [{ videos: compact(v.videos.map(safeParseVideo)) }]),
  }),
});

export const iqiyiEpisodeTabSchema = z
  .union([iqiyiTvTabSchema, iqiyiMovieTabSchema, iqiyiVarietyShowTabSchema])
  .transform((v) => compact(v.data.data));

export const iqiyiV3ApiResponseSchema = z
  .object({
    status_code: z.number(),
    data: z
      .object({
        template: z.object({
          tabs: z.array(
            z.object({
              tab_id: z.string(),
              tab_title: z.string(),
              blocks: z.array(z.unknown()),
            }),
          ),
        }),
      })
      .optional(),
  })
  .transform((v) => {
    let result: IqiyiEpisodeGroup[] = [];
    for (const tab of v.data?.template.tabs ?? []) {
      for (const block of tab.blocks) {
        const { success, data } = iqiyiEpisodeTabSchema.safeParse(block);
        if (success) {
          result = result.concat(data);
        }
      }
    }
    return result;
  });

export const iqiyiVideoBaseInfoResponseSchema = z.object({
  data: z.object({
    tvId: z.int(),
    albumId: z.int(),
    durationSec: z.int(),
  }),
});

const iqiyiCommentsEntrySchema = z.object({
  int: z.number(),
  list: z.object({
    bulletInfo: z
      .array(
        z.unknown().transform(
          (v) =>
            z
              .object({
                contentId: z.string(),
                content: z.string(),
                showTime: z.number(),
                likeCount: z.unknown().optional(),
                color: z
                  .string()
                  .optional()
                  .default(DEFAULT_COLOR_HEX)
                  .transform((v) => parseInt(v, 16)),
              })
              .transform((v) => {
                return providerCommentItemSchema.safeParse({
                  id: v.contentId.toString(),
                  timestamp: v.showTime,
                  color: v.color,
                  content: v.content,
                  likeCount: v.likeCount,
                }).data;
              })
              .safeParse(v).data,
        ),
      )
      .transform((v) => compact(v)),
  }),
});

export const iqiyiCommentsResponseSchema = z
  .object({
    danmu: z.looseObject({
      data: z.object({
        entry: z
          .array(z.unknown().transform((v) => iqiyiCommentsEntrySchema.safeParse(v).data?.list.bulletInfo))
          .transform((v) => compact(v.flat())),
      }),
    }),
  })
  .transform((v) => v.danmu.data.entry);
