import {
  isProviderName,
  normalizeAirDate,
  type ProviderName,
  parseVarietyEpisodeIdentity,
  splitProviderIdString,
} from "@rexnow/scraper-kit";
import { uniqBy } from "es-toolkit";
import { ALL_EPISODES_ANIME_PREFIX, type MediaType, PROVIDER_NAMES } from "./libs/constants";
import { type GetEpisodeParam, scraper } from "./scrapers";

const DEFAULT_VIDEO_PREFIX = "unverified|";
const DEFAULT_VIDEO_TITLE = "默认视频（集数未核实）";

type EpisodeSource = "mediaRef" | "douban" | "search";

export class EpisodeSelection {
  private readonly collections = new Map<string, { provider: ProviderName; idString: string }>();
  private readonly defaultVideos = new Map<string, AnimeItem>();

  constructor(private readonly params: SearchDanmuParams) {}

  private collection({ provider, idString }: GetEpisodeParam, source: EpisodeSource) {
    if (!isProviderName(provider)) return [];
    try {
      const { collectionId, hasCollection, hasVideo } = splitProviderIdString(provider, idString);
      if (source === "douban" && hasVideo) {
        const videoId = `${provider}:${idString}`;
        this.defaultVideos.set(videoId, {
          animeId: `${DEFAULT_VIDEO_PREFIX}${videoId}`,
          animeTitle: `[${PROVIDER_NAMES[provider]}] ${DEFAULT_VIDEO_TITLE}`,
        });
      }
      if (!hasCollection) return [];
      const collection = { provider, idString: collectionId };
      this.collections.set(`${provider}:${collectionId}`, collection);
      return [collection];
    } catch {
      return [];
    }
  }

  async match(source: EpisodeSource, items: GetEpisodeParam[]) {
    const { type, episode, episodeName, airDate } = this.params;
    const requested = type === "tv" && episode && source !== "mediaRef" ? parseInt(episode, 10) : undefined;
    const inputs = items.flatMap((item) => {
      if (type === "tv" && source !== "search") {
        const collections = this.collection(item, source);
        if (source === "douban") return collections;
      }
      return [item];
    });
    if (!inputs.length) return [];
    if (
      type === "tv" &&
      source !== "search" &&
      requested === undefined &&
      !inputs.some((item) => item.episodeNumber !== undefined) &&
      !normalizeAirDate(airDate) &&
      parseVarietyEpisodeIdentity(episodeName ?? "").episodeNumber === null
    ) {
      return [];
    }
    const results = await scraper.getEpisodes(
      ...inputs.map((item) => ({
        ...item,
        ...(requested !== undefined ? { episodeNumber: requested } : {}),
        ...(episodeName ? { episodeName: episodeName.toString() } : {}),
        ...(airDate ? { airDate: airDate.toString() } : {}),
      })),
    );
    const matches = uniqBy(
      results.filter((item) => requested === undefined || item.episodeNumber === requested),
      (item) => item.episodeId,
    );
    if (type !== "tv" || source === "search") return matches;
    const counts = new Map<string, number>();
    for (const { provider } of matches) counts.set(provider, (counts.get(provider) ?? 0) + 1);
    return matches.filter((item) => !item.ambiguousCollection && counts.get(item.provider) === 1);
  }

  async manualChoices(): Promise<AnimeItem[]> {
    const choices = await Promise.all(
      [...this.collections.entries()].map(async ([key, collection]) => {
        const all = await scraper.getEpisodes({ ...collection, listAll: true });
        if (!all.length) return null;
        const title = all.some((item) => item.variety)
          ? `没对上这一期，全部 ${all.length} 期手动选`
          : `未确定分集，${all.length} 集手动选`;
        return {
          animeId: `${ALL_EPISODES_ANIME_PREFIX}${key}`,
          animeTitle: `[${PROVIDER_NAMES[collection.provider]}] ${title}`,
        };
      }),
    );
    const lists = choices.filter((item) => item !== null);
    return lists.length ? lists : [...this.defaultVideos.values()];
  }
}

export function getEpisodeDetails({ animeId, type, episode, episodeName, airDate }: GetDetailParams) {
  const id = animeId.toString();
  if (id.startsWith(ALL_EPISODES_ANIME_PREFIX)) {
    const [provider, idString] = id.slice(ALL_EPISODES_ANIME_PREFIX.length).split(":");
    return scraper.getEpisodes({ provider, idString, listAll: true });
  }
  if (id.startsWith(DEFAULT_VIDEO_PREFIX)) {
    return [{ episodeId: id.slice(DEFAULT_VIDEO_PREFIX.length), episodeTitle: DEFAULT_VIDEO_TITLE }];
  }
  return scraper.getDetailWithAnimeId(id, type as MediaType, episode, {
    ...(episodeName ? { episodeName: episodeName.toString() } : {}),
    ...(airDate ? { airDate: airDate.toString() } : {}),
  });
}
