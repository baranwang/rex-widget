import type { ProviderName } from "./provider-metadata";
import type { z } from "./runtime";
import { createScraperRegistry, type ScraperProviderMap } from "./scrapers";
import type { BilibiliId } from "./scrapers/bilibili";
import type { IqiyiId } from "./scrapers/iqiyi";
import type { MgTVId as MgtvId } from "./scrapers/mgtv/schema";
import type { RenRenId as RenrenId } from "./scrapers/renren";
import type { TencentId } from "./scrapers/tencent";
import type { YoukuId } from "./scrapers/youku";

export { isProviderName, providerNames } from "./provider-metadata";
export type { BilibiliId, IqiyiId, MgtvId, ProviderName, RenrenId, TencentId, YoukuId };

export type ProviderId = {
  tencent: TencentId;
  youku: YoukuId;
  iqiyi: IqiyiId;
  bilibili: BilibiliId;
  mgtv: MgtvId;
  renren: RenrenId;
};

const scraperMap = createScraperRegistry().scraperMap;

type ProviderScraper<P extends ProviderName> = ScraperProviderMap[P];

function getProviderScraper<P extends ProviderName>(provider: P): ProviderScraper<P> {
  return scraperMap[provider];
}

export function parseProviderIdString<P extends ProviderName>(
  provider: P,
  idString: string,
): z.infer<ProviderScraper<P>["idSchema"]> {
  return getProviderScraper(provider).parseProviderIdString(idString) as z.infer<ProviderScraper<P>["idSchema"]>;
}

export function generateProviderIdString<P extends ProviderName>(
  provider: P,
  id: Partial<ProviderId[P]> | Record<string, unknown>,
): string {
  switch (provider) {
    case "tencent":
      return scraperMap.tencent.generateIdString(id as unknown as TencentId);
    case "youku":
      return scraperMap.youku.generateIdString(id as unknown as YoukuId);
    case "iqiyi":
      return scraperMap.iqiyi.generateIdString(id as unknown as IqiyiId);
    case "bilibili":
      return scraperMap.bilibili.generateIdString(id as unknown as BilibiliId);
    case "mgtv":
      return scraperMap.mgtv.generateIdString(id as unknown as MgtvId);
    case "renren":
      return scraperMap.renren.generateIdString(
        id as unknown as Parameters<typeof scraperMap.renren.generateIdString>[0],
      );
  }
}

export function splitProviderIdString(provider: ProviderName, idString: string) {
  const parts = (collection: Record<string, unknown>, hasVideo: boolean) => ({
    collectionId: generateProviderIdString(provider, collection),
    hasCollection: Object.values(collection).some(Boolean),
    hasVideo,
  });
  switch (provider) {
    case "tencent": {
      const { cid, vid } = parseProviderIdString(provider, idString);
      return parts({ cid }, Boolean(vid));
    }
    case "youku": {
      const { showId, vid } = parseProviderIdString(provider, idString);
      return parts({ showId }, Boolean(vid));
    }
    case "iqiyi": {
      const { entityId, episodeId } = parseProviderIdString(provider, idString);
      return parts({ entityId }, Boolean(episodeId));
    }
    case "bilibili": {
      const { seasonId, aid, cid } = parseProviderIdString(provider, idString);
      return parts({ seasonId }, Boolean(aid && cid));
    }
    case "mgtv": {
      const { dramaId, videoId } = parseProviderIdString(provider, idString);
      return parts({ dramaId }, Boolean(videoId));
    }
    case "renren": {
      const { dramaId, episodeId } = parseProviderIdString(provider, idString);
      return parts({ dramaId }, episodeId !== undefined);
    }
  }
}

export function collectionProviderIdString(provider: ProviderName, idString: string): string {
  return splitProviderIdString(provider, idString).collectionId;
}
