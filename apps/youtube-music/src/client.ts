import { buildAccountAuthHeaders, hasAccountAuth, isYouTubeHostname, parseHttpsUrlParts, setQueryParams } from "./auth";
import {
  type AudioFormatPreference,
  buildIosProfile,
  buildTvProfile,
  buildVisionOsProfile,
  buildWebRemixProfile,
  type InnertubeClientProfile,
  IOS_UA,
  LOGIN_REFRESH_MARGIN_MS,
  type PlayerTypePreference,
  VISION_UA,
  WEB_UA,
  YOUTUBE_LOGIN_REFRESH_URL,
  YTM_SITE,
} from "./constants";
import { findAll, imageOf, type JsonRecord, secondsOf, textOf, type YtmTrackRef } from "./parser";
import {
  type CachedAudioStream,
  clearCachedVisitorData,
  currentLoginToken,
  getCachedStream,
  getCachedVisitorData,
  type LoginToken,
  type RuntimeConfig,
  setCachedStream,
  setCachedVisitorData,
  syncRuntimeConfig,
  updateLoginToken,
} from "./storage";

interface AdaptiveFormat {
  itag?: number;
  url?: string;
  mimeType?: string;
  bitrate?: number;
  isDrc?: boolean;
  audioTrack?: {
    audioIsDefault?: boolean;
  };
}

interface PlayerResponse {
  playabilityStatus?: {
    status?: string;
    reason?: string;
  };
  streamingData?: {
    adaptiveFormats?: AdaptiveFormat[];
    hlsManifestUrl?: string;
  };
  videoDetails?: {
    videoId?: string;
    title?: string;
    lengthSeconds?: string;
    channelId?: string;
    author?: string;
    thumbnail?: {
      thumbnails?: Array<{ url?: string; width?: number; height?: number }>;
    };
  };
  playbackTracking?: {
    videostatsPlaybackUrl?: {
      baseUrl?: string;
    };
  };
}

function isHttp401Error(error: unknown): boolean {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : String(error);
  return /^HTTP\s+401\b/i.test(message);
}

/**
 * access token 快过期时通过 apps/auth 续期。
 * refresh token 失效（Worker 返回 401）就清掉登录，退回手动 Cookie；网络等其他错误保留登录，下次再试，
 * 但 access token 已过期时这次先不带它，免得过期令牌换来 401 把还有效的 refresh token 一起删掉。
 */
export async function refreshLoginIfDue(config: RuntimeConfig, now = Date.now()): Promise<RuntimeConfig> {
  const token = currentLoginToken(config);
  if (!token || token.expiresAt - LOGIN_REFRESH_MARGIN_MS > now) {
    return { ...config, accessToken: token?.accessToken ?? "" };
  }
  if (!token.refreshToken) {
    return updateLoginToken(config, token, null);
  }
  let next: Partial<LoginToken> | undefined;
  try {
    const response = await Widget.http.request<Partial<LoginToken>>({
      url: YOUTUBE_LOGIN_REFRESH_URL,
      method: "POST",
      headers: { "content-type": "application/json" },
      data: { refreshToken: token.refreshToken },
      timeout: 10,
    });
    next = response.data;
  } catch (error) {
    if (isHttp401Error(error)) {
      return updateLoginToken(config, token, null);
    }
    console.warn("refreshing YouTube Music login failed:", error instanceof Error ? error.message : String(error));
  }
  if (typeof next?.accessToken !== "string" || !next.accessToken) {
    const current = currentLoginToken(config);
    return { ...config, accessToken: current && current.expiresAt > now ? current.accessToken : "" };
  }
  return updateLoginToken(config, token, {
    accessToken: next.accessToken,
    refreshToken: typeof next.refreshToken === "string" && next.refreshToken ? next.refreshToken : token.refreshToken,
    expiresAt: Number(next.expiresAt) || now + 60 * 60 * 1000,
  });
}

type GlobalParams = Parameters<typeof syncRuntimeConfig>[0];

export async function runWithLogin<Result>(
  params: GlobalParams,
  load: (config: RuntimeConfig) => Promise<Result>,
): Promise<Result> {
  const config = await refreshLoginIfDue(syncRuntimeConfig(params));
  currentLoginToken(config);
  const result = await load(config);
  currentLoginToken(config);
  return result;
}

export function withLogin<Params extends GlobalParams, Result>(
  load: (params: Params, config: RuntimeConfig) => Promise<Result>,
) {
  return (params: Params) => runWithLogin(params, (config) => load(params, config));
}

export async function callInnertube<T = JsonRecord>(
  endpoint: string,
  body: Record<string, unknown>,
  config: RuntimeConfig,
  profile: InnertubeClientProfile = buildWebRemixProfile(config.language),
  timeoutSeconds = 20,
  retriedLogin = false,
): Promise<T> {
  const token = currentLoginToken(config);
  const sentToken = profile.loginToken && config.accessToken ? token : null;
  const auth = profile.anonymous
    ? {}
    : buildAccountAuthHeaders(
        { cookie: config.cookie, accessToken: sentToken?.accessToken ?? "" },
        Boolean(profile.loginToken),
        YTM_SITE,
      );
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": WEB_UA,
    origin: YTM_SITE,
    "x-origin": YTM_SITE,
    ...auth,
    ...(profile.headers || {}),
  };

  try {
    const response = await Widget.http.request<T>({
      url: `${YTM_SITE}/youtubei/v1/${endpoint}?prettyPrint=false`,
      method: "POST",
      headers,
      data: {
        context: { client: profile.client },
        ...body,
      },
      timeout: timeoutSeconds,
    });
    currentLoginToken(config);
    return response.data;
  } catch (error) {
    currentLoginToken(config);
    if (!profile.anonymous && isHttp401Error(error)) {
      if (sentToken) {
        const next = updateLoginToken(config, sentToken, retriedLogin ? null : { ...sentToken, expiresAt: 0 });
        const refreshed =
          !retriedLogin && next.accessToken === sentToken.accessToken ? await refreshLoginIfDue(next) : next;
        if (!retriedLogin && refreshed.accessToken && refreshed.accessToken !== sentToken.accessToken) {
          return callInnertube<T>(endpoint, body, refreshed, profile, timeoutSeconds, true);
        }
        if (currentLoginToken(refreshed)) {
          throw new Error(Widget.i18n("YouTube Music 登录续期失败，请稍后重试"));
        }
        throw new Error(
          Widget.i18n("YouTube Music 登录已失效，请在模块设置的「模块操作」里点「登录 YouTube Music」重新登录"),
        );
      }
      if (config.cookie) {
        throw new Error(Widget.i18n("YouTube Music 登录状态已失效，请更新 Cookie"));
      }
    }
    throw error;
  }
}

export function browseById(
  browseId: string,
  config: RuntimeConfig,
  extraBody: Record<string, unknown> = {},
): Promise<JsonRecord> {
  return callInnertube("browse", { browseId, ...extraBody }, config);
}

export function browseContinuation(continuation: string, config: RuntimeConfig): Promise<JsonRecord> {
  return callInnertube("browse", { continuation }, config);
}

/** 用登录令牌走电视版接口；body 传 browseId 或 continuation */
export function browseTv(
  body: { browseId: string } | { continuation: string },
  config: RuntimeConfig,
): Promise<JsonRecord> {
  return callInnertube("browse", body, config, buildTvProfile(config.language));
}

export async function enrichTrackDurations(tracks: YtmTrackRef[], config: RuntimeConfig): Promise<YtmTrackRef[]> {
  const missing = Array.from(new Set(tracks.filter((track) => !track.duration).map((track) => track.id))).slice(0, 100);
  if (!missing.length) {
    return tracks;
  }
  const known: Record<string, number> = {};
  try {
    const response = await callInnertube("music/get_queue", { videoIds: missing }, config);
    for (const panel of findAll<JsonRecord>(response, "playlistPanelVideoRenderer")) {
      const id = typeof panel.videoId === "string" ? panel.videoId : "";
      const seconds = secondsOf(textOf(panel.lengthText));
      if (id && seconds > 0) {
        known[id] = seconds;
      }
    }
  } catch (error) {
    currentLoginToken(config);
    console.warn("music/get_queue failed:", error instanceof Error ? error.message : String(error));
  }
  for (const track of tracks) {
    if (!track.duration && known[track.id]) {
      track.duration = known[track.id];
    }
  }
  return tracks;
}

export async function getVisitorData(config: RuntimeConfig, forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const cached = getCachedVisitorData();
    if (cached) {
      return cached;
    }
  }
  const response = await callInnertube<JsonRecord>("visitor_id", {}, config, {
    ...buildWebRemixProfile(config.language),
    anonymous: true,
  });
  const responseContext = response.responseContext as JsonRecord | undefined;
  const visitorData = typeof responseContext?.visitorData === "string" ? responseContext.visitorData : "";
  if (!visitorData) {
    throw new Error(Widget.i18n("YouTube 未返回有效的访问标识 (visitorData)"));
  }
  currentLoginToken(config);
  setCachedVisitorData(visitorData);
  return visitorData;
}

export function selectBestAudioFormat(
  adaptiveFormats: AdaptiveFormat[] | undefined,
  preference: AudioFormatPreference,
): AdaptiveFormat | null {
  const candidates = (adaptiveFormats || []).filter((format) => {
    if (!format.mimeType?.startsWith("audio/") || !format.url || format.isDrc) {
      return false;
    }
    if (format.audioTrack && format.audioTrack.audioIsDefault === false) {
      return false;
    }
    return true;
  });

  if (!candidates.length) {
    return null;
  }

  const pickHighest = (list: AdaptiveFormat[]): AdaptiveFormat | null => {
    let best: AdaptiveFormat | null = null;
    for (const item of list) {
      if (!best || (item.bitrate || 0) > (best.bitrate || 0)) {
        best = item;
      }
    }
    return best;
  };

  if (preference === "aac") {
    const mp4 = candidates.filter((f) => f.mimeType?.startsWith("audio/mp4"));
    return pickHighest(mp4) || pickHighest(candidates);
  }
  if (preference === "opus") {
    const webm = candidates.filter((f) => f.mimeType?.startsWith("audio/webm"));
    return pickHighest(webm) || pickHighest(candidates);
  }
  return pickHighest(candidates);
}

export function resolvePlayerType(preference: PlayerTypePreference, mimeType: string): "system" | "app" | undefined {
  if (preference === "system" || preference === "app") {
    return preference;
  }
  // iOS/macOS system AVPlayer cannot decode WebM/Opus; guide Rex to software decoder automatically.
  if (mimeType.startsWith("audio/webm")) {
    return "app";
  }
  return undefined;
}

async function fetchPlayerWithClient(
  videoId: string,
  config: RuntimeConfig,
  clientKind: "visionos" | "ios",
  visitorData: string,
  authenticated = false,
): Promise<Omit<CachedAudioStream, "cachedAt">> {
  const profile =
    clientKind === "visionos"
      ? buildVisionOsProfile(visitorData, !authenticated)
      : buildIosProfile(visitorData, !authenticated);
  const response = await callInnertube<PlayerResponse>(
    "player",
    { videoId, contentCheckOk: true, racyCheckOk: true },
    config,
    profile,
  );
  const status = response.playabilityStatus;
  if (status?.status !== "OK") {
    const reason = status?.reason || `YouTube playability status: ${status?.status || "UNKNOWN"}`;
    throw new Error(reason);
  }

  const chosen = selectBestAudioFormat(response.streamingData?.adaptiveFormats, config.audioFormat);
  const hlsUrl =
    typeof response.streamingData?.hlsManifestUrl === "string" ? response.streamingData.hlsManifestUrl.trim() : "";
  const streamUrl = chosen?.url || hlsUrl;
  const mimeType = chosen?.mimeType || (hlsUrl ? "application/x-mpegURL" : "");
  if (!streamUrl || !mimeType) {
    throw new Error(Widget.i18n("YouTube 未返回可直接播放的音频流"));
  }

  const details = response.videoDetails;
  const durationSec = details?.lengthSeconds ? Number(details.lengthSeconds) : 0;

  return {
    url: streamUrl,
    mimeType,
    bitrate: chosen?.bitrate || 0,
    headers: {
      "User-Agent": clientKind === "ios" ? IOS_UA : VISION_UA,
    },
    ...(Number.isFinite(durationSec) && durationSec > 0 ? { duration: durationSec } : {}),
    ...(details?.title ? { title: details.title } : {}),
    ...(details?.author ? { author: details.author.replace(/\s*-\s*Topic$/i, "") } : {}),
    ...(details?.channelId ? { channelId: details.channelId } : {}),
    ...(details?.thumbnail ? { coverUrl: imageOf(details.thumbnail) } : {}),
  };
}

export async function resolveAudioStream(videoId: string, config: RuntimeConfig): Promise<CachedAudioStream> {
  const cached = getCachedStream(videoId, config.audioFormat);
  if (cached) {
    return cached;
  }

  const hasCookie = hasAccountAuth(config);
  const attempts: Array<{ client: "visionos" | "ios"; authenticated: boolean; refreshVisitor?: boolean }> = [
    { client: "visionos", authenticated: false },
    ...(hasCookie ? [{ client: "visionos" as const, authenticated: true }] : []),
    { client: "ios", authenticated: false, refreshVisitor: true },
    ...(hasCookie ? [{ client: "ios" as const, authenticated: true }] : []),
  ];

  let visitorData = await getVisitorData(config);
  let firstError: unknown;

  for (const attempt of attempts) {
    if (attempt.refreshVisitor) {
      clearCachedVisitorData();
      visitorData = await getVisitorData(config, true);
    }
    try {
      const stream = await fetchPlayerWithClient(videoId, config, attempt.client, visitorData, attempt.authenticated);
      setCachedStream(config, videoId, stream);
      return { ...stream, cachedAt: Date.now() };
    } catch (error) {
      currentLoginToken(config);
      if (firstError === undefined) {
        firstError = error;
      }
      console.warn(
        `${attempt.client.toUpperCase()}${attempt.authenticated ? " (cookie)" : ""} player failed for ${videoId}:`,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  throw firstError;
}

function playbackNonce(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export async function reportPlaybackHistory(videoId: string, config: RuntimeConfig): Promise<void> {
  if (!config.reportHistory || !hasAccountAuth(config)) {
    return;
  }
  try {
    const player = await callInnertube<PlayerResponse>(
      "player",
      { videoId, playbackContext: { contentPlaybackContext: {} } },
      config,
      buildWebRemixProfile(config.language),
      8,
    );
    const baseUrl = player.playbackTracking?.videostatsPlaybackUrl?.baseUrl;
    if (!baseUrl) {
      return;
    }
    const parsed = parseHttpsUrlParts(baseUrl);
    if (!parsed || !isYouTubeHostname(parsed.hostname)) {
      return;
    }
    const trackingUrl = setQueryParams(baseUrl, {
      ver: "2",
      c: "WEB_REMIX",
      cpn: playbackNonce(),
    });
    currentLoginToken(config);
    await Widget.http.request({
      url: trackingUrl,
      method: "GET",
      headers: {
        "user-agent": WEB_UA,
        referer: `${YTM_SITE}/`,
        ...buildAccountAuthHeaders(config, false, parsed.origin),
      },
      timeout: 8,
      decodable: false,
    });
  } catch (error) {
    console.warn(`reporting playback for ${videoId} failed:`, error instanceof Error ? error.message : String(error));
  }
}
