// 直接复用插件里纯函数的 eapi 加密与客户端常量，保证 Worker 和插件用同一套客户端身份
import { MANAGED_COOKIE_NAMES } from "../../../netease-music/src/auth";
import { EAPI_CLIENT, EAPI_UA, NCM_EAPI_HOST, NCM_SITE, WEB_UA } from "../../../netease-music/src/constants";
import { encodeEapiPayload } from "../../../netease-music/src/crypto";
import { encodeWeapiPayload } from "./weapi";

type JsonRecord = Record<string, unknown>;

interface NeteaseResponse {
  body: JsonRecord;
  setCookies: string[];
}

export class NeteaseLoginError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

function randomHex(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2)));
  return [...bytes]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length)
    .toUpperCase();
}

async function readResponse(response: Response): Promise<NeteaseResponse> {
  if (!response.ok) {
    throw new NeteaseLoginError(`网易云请求失败（HTTP ${response.status}）`);
  }
  const text = await response.text();
  let body: JsonRecord;
  try {
    body = JSON.parse(text) as JsonRecord;
  } catch {
    throw new NeteaseLoginError("网易云返回了无法解析的响应");
  }
  return { body, setCookies: response.headers.getSetCookie() };
}

async function eapiRequest(path: string, payload: JsonRecord): Promise<NeteaseResponse> {
  const now = Date.now();
  const header: Record<string, string> = {
    ...EAPI_CLIENT,
    deviceId: randomHex(52),
    mobilename: "",
    buildver: String(Math.floor(now / 1000)),
    requestId: `${now}_${String(Math.floor(Math.random() * 1000)).padStart(4, "0")}`,
    __csrf: "",
  };
  const params = encodeEapiPayload(path, { ...payload, header, e_r: false });
  const response = await fetch(`${NCM_EAPI_HOST}${path.replace(/^\/api\//, "/eapi/")}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": EAPI_UA,
      cookie: Object.entries(header)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("; "),
    },
    body: `params=${params}`,
  });
  return readResponse(response);
}

async function weapiRequest(path: string, payload: JsonRecord): Promise<NeteaseResponse> {
  const { params, encSecKey } = await encodeWeapiPayload({ ...payload, csrf_token: "" });
  const response = await fetch(`${NCM_SITE}${path.replace(/^\/api\//, "/weapi/")}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": WEB_UA,
      referer: `${NCM_SITE}/`,
      cookie: "os=pc; __remember_me=true",
    },
    body: new URLSearchParams({ params, encSecKey }).toString(),
  });
  return readResponse(response);
}

/** 只把插件会用到的 Cookie（MUSIC_U、__csrf、NMTID）交回插件，其余丢弃 */
export function pickLoginCookie(setCookies: string[]): string | null {
  const picked = new Map<string, string>();
  for (const line of setCookies) {
    const pair = line.split(";", 1)[0];
    const eq = pair.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if ((MANAGED_COOKIE_NAMES as readonly string[]).includes(name) && value) {
      picked.set(name, value);
    }
  }
  if (!picked.get("MUSIC_U")) {
    return null;
  }
  return [...picked].map(([name, value]) => `${name}=${value}`).join("; ");
}

function apiMessage(body: JsonRecord, fallback: string): string {
  const message = body.message ?? body.msg;
  return typeof message === "string" && message.trim() ? message.trim() : fallback;
}

export async function createQrLogin(): Promise<{ key: string; url: string }> {
  const { body } = await eapiRequest("/api/login/qrcode/unikey", { type: 3 });
  if (body.code !== 200 || typeof body.unikey !== "string") {
    throw new NeteaseLoginError(apiMessage(body, "获取登录二维码失败"), Number(body.code));
  }
  return { key: body.unikey, url: `${NCM_SITE}/login?codekey=${encodeURIComponent(body.unikey)}` };
}

export type QrLoginState =
  | { status: "waiting" }
  | { status: "scanned"; nickname?: string }
  | { status: "expired" }
  | { status: "success"; cookie: string };

export async function checkQrLogin(key: string): Promise<QrLoginState> {
  const { body, setCookies } = await eapiRequest("/api/login/qrcode/client/login", { key, type: 3 });
  switch (body.code) {
    case 800:
      return { status: "expired" };
    case 801:
      return { status: "waiting" };
    case 802:
      return { status: "scanned", nickname: typeof body.nickname === "string" ? body.nickname : undefined };
    case 803: {
      const cookie = pickLoginCookie(setCookies);
      if (!cookie) {
        throw new NeteaseLoginError("登录成功但没有拿到 MUSIC_U，请重试");
      }
      return { status: "success", cookie };
    }
    default:
      throw new NeteaseLoginError(apiMessage(body, "检查扫码状态失败"), Number(body.code));
  }
}

export async function sendLoginCaptcha(phone: string, countryCode: string): Promise<void> {
  const { body } = await weapiRequest("/api/sms/captcha/sent", {
    ctcode: countryCode,
    secrete: "music_middleuser_pclogin",
    cellphone: phone,
  });
  if (body.code !== 200) {
    throw new NeteaseLoginError(apiMessage(body, "验证码发送失败"), Number(body.code));
  }
}

export async function loginWithCaptcha(phone: string, countryCode: string, captcha: string): Promise<string> {
  const { body, setCookies } = await weapiRequest("/api/w/login/cellphone", {
    type: "1",
    https: "true",
    phone,
    countrycode: countryCode,
    captcha,
    remember: "true",
  });
  if (body.code !== 200) {
    throw new NeteaseLoginError(apiMessage(body, "登录失败，请检查验证码"), Number(body.code));
  }
  const cookie = pickLoginCookie(setCookies);
  if (!cookie) {
    throw new NeteaseLoginError("登录成功但没有拿到 MUSIC_U，请重试");
  }
  return cookie;
}
