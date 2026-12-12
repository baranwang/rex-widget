import { Fetch } from "@rexnow/libs-fetch";
import { storage, TTL_2_HOURS, TTL_7_DAYS } from "@rexnow/libs-storage";

const CREATE_CHANGE_REQUEST_URL = "https://api.mediaref.org/mediaref.v1.ChangeRequestService/CreateChangeRequest";
const REPORT_TIMEOUT_SECONDS = 3;

export interface MediaRefLead {
  target: { type: "movie"; id: number } | { type: "tv"; id: number; season: number };
  namespace: string;
  nativeId: string;
  cacheKey: string;
  createTaskId?: () => string;
}

async function submitLead(fetch: Fetch, apiKey: string, lead: MediaRefLead): Promise<number> {
  const { target, namespace, nativeId, createTaskId } = lead;
  try {
    await fetch.post(
      CREATE_CHANGE_REQUEST_URL,
      {
        target: { tmdb: { type: target.type === "tv" ? "MEDIA_TYPE_TV" : "MEDIA_TYPE_MOVIE", id: target.id } },
        namespace,
        nativeId,
        ...(namespace === "douban" ? {} : { variantDescription: "原声", setDefaultVariant: true }),
        segments: target.type === "tv" ? [{ wholeSeason: { season: target.season, baseline: "tmdb" } }] : [],
        ...(createTaskId ? { taskId: createTaskId() } : {}),
      },
      {
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        timeout: REPORT_TIMEOUT_SECONDS,
        successStatus: [200],
      },
    );
    return TTL_7_DAYS;
  } catch (error) {
    console.error("MediaRef lead report failed", lead.cacheKey, error instanceof Error ? error.message : error);
    return TTL_2_HOURS;
  }
}

export async function submitMediaRefLeads(leads: readonly MediaRefLead[], apiKey: string): Promise<void> {
  if (!apiKey || !leads.length) return;
  const unique = new Map(leads.map((lead) => [lead.cacheKey, lead]));
  const fetch = new Fetch();
  await Promise.all(
    Array.from(unique.values(), async (lead) => {
      try {
        if (await storage.getJson(lead.cacheKey)) return;
        const ttl = await submitLead(fetch, apiKey, lead);
        await storage.setJson(lead.cacheKey, true, { ttl });
      } catch (error) {
        console.error("MediaRef lead cache failed", lead.cacheKey, error instanceof Error ? error.message : error);
      }
    }),
  );
}
