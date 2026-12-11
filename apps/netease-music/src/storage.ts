import { type ManagedCookieName, parseCookieAuthInput, type SetCookieUpdate, serializeCookiePairs } from "./auth";
import {
  ACCOUNT_CACHE_TTL_MS,
  ARTIST_AVATAR_CACHE_TTL_MS,
  GENRE_COVER_CACHE_TTL_MS,
  type PlayerTypePreference,
  QUALITY_LEVELS,
  type QualityPreference,
  STREAM_CACHE_TTL_MS,
} from "./constants";

const KEYS = {
  config: "ncm:config",
  deviceId: "ncm:deviceId",
  serverCookies: "ncm:serverCookies",
  account: "ncm:account",
  streams: "ncm:streams",
  songMeta: "ncm:songMeta",
  genreCovers: "ncm:genreCovers",
  artistAvatars: "ncm:artistAvatars",
  /** 由 apps/auth 登录页通过 rex://module-kv 直接写入 */
  loginCookie: "ncm:loginCookie",
  /** 上次生效的 Cookie，用来在登录 / 退出 / 改 Cookie 后清掉账号和音频缓存 */
  activeCookie: "ncm:activeCookie",
  /** 登录 Cookie 上次续期（或登录）的时间戳 */
  loginRefreshedAt: "ncm:loginRefreshedAt",
  /** 续期时发现登录已失效、登录 Cookie 已被清掉 */
  loginExpired: "ncm:loginExpired",
} as const;

const MAX_STREAM_ENTRIES = 50;
const MAX_SONG_META_ENTRIES = 160;
const MAX_ARTIST_AVATAR_ENTRIES = 300;

export interface RuntimeConfig {
  cookie: string;
  quality: QualityPreference;
  allowTrial: boolean;
  playerType: PlayerTypePreference;
  reportHistory: boolean;
}

export interface CachedAccount {
  uid: string;
  nickname: string;
  cookieKey: string;
  cachedAt: number;
}

export interface CachedAudioStream {
  url: string;
  format: string;
  level: string;
  bitrate: number;
  isTrial: boolean;
  cachedAt: number;
}

export interface CachedSongMeta {
  id: string;
  title: string;
  subtitle?: string;
  posterPath?: string;
  coverUrl?: string;
  duration?: number;
  durationText?: string;
  peoples?: PersonItem[];
  mvId?: number;
  albumId?: string;
}

const DEFAULT_CONFIG: RuntimeConfig = {
  cookie: "",
  quality: "exhigh",
  allowTrial: false,
  playerType: "auto",
  reportHistory: false,
};

function readStorage<T>(key: string): T | null {
  try {
    const raw = Widget.storage.get<T | string>(key);
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return raw as unknown as T;
      }
    }
    return raw;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    Widget.storage.set(key, value);
  } catch {
    // Ignore storage write errors in restricted runtimes
  }
}

function removeStorage(key: string): void {
  try {
    Widget.storage.remove(key);
  } catch {
    // Ignore
  }
}

export function normalizeQuality(value?: string): QualityPreference {
  if (value && (QUALITY_LEVELS as readonly string[]).includes(value)) {
    return value as QualityPreference;
  }
  return "exhigh";
}

export function normalizePlayerType(value?: string): PlayerTypePreference {
  if (value === "system" || value === "app" || value === "auto") {
    return value;
  }
  return "auto";
}

/**
 * 扫码 / 验证码登录写入的 Cookie 优先于手动填写的 Cookie。
 * 每条读取路径都经过这里：生效 Cookie 一变（登录、退出、改 Cookie）就清掉账号和音频缓存，
 * 因为音频缓存的 key 不含账号，否则登录后可能继续拿到之前的试听地址。
 */
function withLoginCookie(config: RuntimeConfig): RuntimeConfig {
  const login = readStorage<string>(KEYS.loginCookie);
  const effective = typeof login === "string" && login.trim() ? { ...config, cookie: login.trim() } : config;
  const active = readStorage<unknown>(KEYS.activeCookie);
  if (active === null || String(active) !== effective.cookie) {
    removeStorage(KEYS.account);
    removeStorage(KEYS.streams);
    writeStorage(KEYS.activeCookie, effective.cookie);
    // 新登录或续期换了 MUSIC_U：从现在起重新计时
    if (effective !== config) {
      writeStorage(KEYS.loginRefreshedAt, Date.now());
      removeStorage(KEYS.loginExpired);
    }
  }
  return effective;
}

export function hasLoginCookie(): boolean {
  const login = readStorage<string>(KEYS.loginCookie);
  return typeof login === "string" && login.trim() !== "";
}

export function clearLoginCookie(): void {
  removeStorage(KEYS.loginCookie);
}

/** 续期发现登录已失效：清掉登录 Cookie，退回手动填写的 Cookie，并记下以便提示重新登录 */
export function expireLoginCookie(): void {
  removeStorage(KEYS.loginCookie);
  writeStorage(KEYS.loginExpired, true);
}

export function isLoginExpired(): boolean {
  return readStorage<unknown>(KEYS.loginExpired) === true;
}

export function getLoginRefreshedAt(): number | null {
  const value = Number(readStorage<unknown>(KEYS.loginRefreshedAt));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function markLoginRefreshed(now = Date.now()): void {
  writeStorage(KEYS.loginRefreshedAt, now);
}

export function getRuntimeConfig(): RuntimeConfig {
  return withLoginCookie(readStoredConfig());
}

function readStoredConfig(): RuntimeConfig {
  const stored = readStorage<Partial<RuntimeConfig>>(KEYS.config);
  if (!stored || typeof stored !== "object") {
    return { ...DEFAULT_CONFIG };
  }
  return {
    cookie: typeof stored.cookie === "string" ? stored.cookie : DEFAULT_CONFIG.cookie,
    quality: normalizeQuality(stored.quality),
    allowTrial: Boolean(stored.allowTrial),
    playerType: normalizePlayerType(stored.playerType),
    reportHistory: Boolean(stored.reportHistory),
  };
}

export function syncRuntimeConfig(params?: {
  cookie?: string;
  quality?: string;
  allowTrial?: string;
  playerType?: string;
  reportHistory?: string;
}): RuntimeConfig {
  const prev = readStoredConfig();
  if (!params) {
    return withLoginCookie(prev);
  }
  const next: RuntimeConfig = {
    cookie: typeof params.cookie === "string" ? params.cookie.trim() : prev.cookie,
    quality: params.quality !== undefined ? normalizeQuality(params.quality) : prev.quality,
    allowTrial: params.allowTrial !== undefined ? params.allowTrial === "true" : prev.allowTrial,
    playerType: params.playerType !== undefined ? normalizePlayerType(params.playerType) : prev.playerType,
    reportHistory: params.reportHistory !== undefined ? params.reportHistory === "true" : prev.reportHistory,
  };
  writeStorage(KEYS.config, next);
  return withLoginCookie(next);
}

export function getOrCreateDeviceId(): string {
  const existing = readStorage<string>(KEYS.deviceId);
  if (typeof existing === "string" && /^[0-9A-F]{52}$/.test(existing)) {
    return existing;
  }
  let id = "";
  for (let i = 0; i < 52; i++) {
    id += Math.floor(Math.random() * 16)
      .toString(16)
      .toUpperCase();
  }
  writeStorage(KEYS.deviceId, id);
  return id;
}

export function getServerCookies(): Partial<Record<ManagedCookieName, string>> {
  const stored = readStorage<Partial<Record<ManagedCookieName, string>>>(KEYS.serverCookies);
  if (!stored || typeof stored !== "object") {
    return {};
  }
  return { ...stored };
}

export function applyServerCookieUpdate(update: SetCookieUpdate): void {
  const hasUpdates = Object.keys(update.updates).length > 0;
  if (!hasUpdates && !update.deletes.length) {
    return;
  }
  const next = getServerCookies();
  for (const name of update.deletes) {
    delete next[name];
  }
  for (const [name, value] of Object.entries(update.updates)) {
    if (value) {
      next[name as ManagedCookieName] = value;
    }
  }
  writeStorage(KEYS.serverCookies, next);
  rotateLoginCookie(update.updates.MUSIC_U);
}

/** 网易云下发了新的 MUSIC_U（续期或轮换）时写回登录 Cookie，否则新值存了也用不上 */
function rotateLoginCookie(musicU: string | undefined): void {
  const login = readStorage<string>(KEYS.loginCookie);
  if (!musicU || typeof login !== "string" || !login.trim()) {
    return;
  }
  const { cookies } = parseCookieAuthInput(login);
  if (cookies.MUSIC_U === musicU) {
    return;
  }
  writeStorage(KEYS.loginCookie, serializeCookiePairs({ ...cookies, MUSIC_U: musicU }));
}

export function getCachedAccount(cookieKey: string, now = Date.now()): CachedAccount | null {
  if (!cookieKey) {
    return null;
  }
  const entry = readStorage<CachedAccount>(KEYS.account);
  if (!entry || entry.cookieKey !== cookieKey || !entry.uid) {
    return null;
  }
  if (now - entry.cachedAt > ACCOUNT_CACHE_TTL_MS) {
    return null;
  }
  return entry;
}

export function setCachedAccount(uid: string, nickname: string, cookieKey: string, now = Date.now()): void {
  if (!uid || !cookieKey) {
    return;
  }
  writeStorage(KEYS.account, { uid, nickname, cookieKey, cachedAt: now });
}

export function getCachedStream(
  songId: string,
  quality: QualityPreference,
  allowTrial: boolean,
  now = Date.now(),
): CachedAudioStream | null {
  const map = readStorage<Record<string, CachedAudioStream>>(KEYS.streams);
  if (!map || typeof map !== "object") {
    return null;
  }
  const entry = map[`${songId}:${quality}:${allowTrial ? "1" : "0"}`];
  if (!entry || typeof entry.url !== "string" || typeof entry.cachedAt !== "number") {
    return null;
  }
  if (now - entry.cachedAt > STREAM_CACHE_TTL_MS) {
    return null;
  }
  return entry;
}

export function setCachedStream(
  songId: string,
  quality: QualityPreference,
  allowTrial: boolean,
  stream: Omit<CachedAudioStream, "cachedAt">,
  now = Date.now(),
): void {
  const existing = readStorage<Record<string, CachedAudioStream>>(KEYS.streams);
  const map: Record<string, CachedAudioStream> = existing && typeof existing === "object" ? { ...existing } : {};
  const key = `${songId}:${quality}:${allowTrial ? "1" : "0"}`;
  delete map[key];
  map[key] = { ...stream, cachedAt: now };

  const keys = Object.keys(map);
  if (keys.length > MAX_STREAM_ENTRIES) {
    for (const staleKey of keys.slice(0, keys.length - MAX_STREAM_ENTRIES)) {
      delete map[staleKey];
    }
  }
  writeStorage(KEYS.streams, map);
}

export interface TrackCacheHint {
  id: string;
  mvId?: number;
  albumId?: string;
}

export function cacheSongMetaList(items: VideoItem[], hints?: readonly TrackCacheHint[]): void {
  const songs = items.filter((item) => item.mediaType === "song" && typeof item.id === "string" && item.id);
  if (!songs.length) {
    return;
  }
  const hintMap = new Map<string, TrackCacheHint>();
  if (hints) {
    for (const hint of hints) {
      if (hint.id) {
        hintMap.set(hint.id, hint);
      }
    }
  }
  const existing = readStorage<Record<string, CachedSongMeta>>(KEYS.songMeta);
  const map: Record<string, CachedSongMeta> = existing && typeof existing === "object" ? { ...existing } : {};

  for (const song of songs) {
    const id = String(song.id);
    const prev = map[id];
    const hint = hintMap.get(id);
    const mvId = hint?.mvId ?? prev?.mvId;
    const albumId = hint?.albumId || prev?.albumId;
    delete map[id];
    map[id] = {
      id,
      title: song.title,
      ...(song.subtitle ? { subtitle: song.subtitle } : {}),
      ...(song.posterPath ? { posterPath: song.posterPath } : {}),
      ...(song.coverUrl ? { coverUrl: song.coverUrl } : {}),
      ...(typeof song.duration === "number" ? { duration: song.duration } : {}),
      ...(song.durationText ? { durationText: song.durationText } : {}),
      ...(song.peoples?.length ? { peoples: song.peoples } : {}),
      ...(mvId && mvId > 0 ? { mvId } : {}),
      ...(albumId ? { albumId } : {}),
    };
  }

  const keys = Object.keys(map);
  if (keys.length > MAX_SONG_META_ENTRIES) {
    for (const staleKey of keys.slice(0, keys.length - MAX_SONG_META_ENTRIES)) {
      delete map[staleKey];
    }
  }
  writeStorage(KEYS.songMeta, map);
}

export function getCachedSongMeta(songId: string): CachedSongMeta | null {
  const map = readStorage<Record<string, CachedSongMeta>>(KEYS.songMeta);
  if (!map || typeof map !== "object") {
    return null;
  }
  return map[songId] ?? null;
}

interface CachedGenreCoverEntry {
  url: string;
  cachedAt: number;
}

export function getCachedGenreCovers(now = Date.now()): Record<string, string> {
  const map = readStorage<Record<string, CachedGenreCoverEntry>>(KEYS.genreCovers);
  if (!map || typeof map !== "object") {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(map)) {
    if (entry && typeof entry.url === "string" && typeof entry.cachedAt === "number") {
      if (now - entry.cachedAt <= GENRE_COVER_CACHE_TTL_MS) {
        result[key] = entry.url;
      }
    }
  }
  return result;
}

export function setCachedGenreCovers(covers: Record<string, string>, now = Date.now()): void {
  const entries = Object.entries(covers).filter(([, url]) => Boolean(url));
  if (!entries.length) {
    return;
  }
  const existing = readStorage<Record<string, CachedGenreCoverEntry>>(KEYS.genreCovers);
  const map: Record<string, CachedGenreCoverEntry> = existing && typeof existing === "object" ? { ...existing } : {};
  for (const [key, url] of entries) {
    map[key] = { url, cachedAt: now };
  }
  writeStorage(KEYS.genreCovers, map);
}

interface CachedArtistAvatarEntry {
  url: string;
  cachedAt: number;
}

export function getCachedArtistAvatars(now = Date.now()): Record<string, string> {
  const map = readStorage<Record<string, CachedArtistAvatarEntry>>(KEYS.artistAvatars);
  if (!map || typeof map !== "object") {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [id, entry] of Object.entries(map)) {
    if (entry && typeof entry.url === "string" && typeof entry.cachedAt === "number") {
      if (now - entry.cachedAt <= ARTIST_AVATAR_CACHE_TTL_MS) {
        result[id] = entry.url;
      }
    }
  }
  return result;
}

export function cacheArtistAvatars(avatars: Record<string, string>, now = Date.now()): void {
  const entries = Object.entries(avatars).filter(([id, url]) => Boolean(id && url));
  if (!entries.length) {
    return;
  }
  const existing = readStorage<Record<string, CachedArtistAvatarEntry>>(KEYS.artistAvatars);
  const map: Record<string, CachedArtistAvatarEntry> = existing && typeof existing === "object" ? { ...existing } : {};
  for (const [id, url] of entries) {
    delete map[id];
    map[id] = { url, cachedAt: now };
  }
  const keys = Object.keys(map);
  if (keys.length > MAX_ARTIST_AVATAR_ENTRIES) {
    for (const staleKey of keys.slice(0, keys.length - MAX_ARTIST_AVATAR_ENTRIES)) {
      delete map[staleKey];
    }
  }
  writeStorage(KEYS.artistAvatars, map);
}
