import type { Env } from "../env";

// Google OAuth 设备码流程：Google 没有给第三方的扫码登录，电视类客户端只能走这条路
const DEVICE_CODE_URL = "https://oauth2.googleapis.com/device/code";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/youtube";

type JsonRecord = Record<string, unknown>;

export class YoutubeLoginError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** 写进插件 Widget.storage 的登录令牌，expiresAt 为毫秒时间戳 */
export interface YoutubeLoginToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

function credentials(env: Env): { clientId: string; clientSecret: string } {
  const clientId = env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = env.YOUTUBE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new YoutubeLoginError("登录服务未配置 Google OAuth 客户端");
  }
  return { clientId, clientSecret };
}

async function postForm(url: string, form: Record<string, string>): Promise<{ status: number; body: JsonRecord }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
  let body: JsonRecord;
  try {
    body = (await response.json()) as JsonRecord;
  } catch {
    throw new YoutubeLoginError(`Google 返回了无法解析的响应（HTTP ${response.status}）`);
  }
  return { status: response.status, body };
}

function errorOf(body: JsonRecord): string {
  return typeof body.error === "string" ? body.error : "";
}

export interface DeviceLogin {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
}

export async function createDeviceLogin(env: Env): Promise<DeviceLogin> {
  const { clientId } = credentials(env);
  const { body } = await postForm(DEVICE_CODE_URL, { client_id: clientId, scope: SCOPE });
  if (typeof body.device_code !== "string" || typeof body.user_code !== "string") {
    throw new YoutubeLoginError("获取登录代码失败", errorOf(body) || undefined);
  }
  // Google 的授权页认 user_code 参数并自动填好代码，链接和二维码都用这个地址，省得用户手输
  const verificationUrl = new URL(
    typeof body.verification_url === "string" ? body.verification_url : "https://www.google.com/device",
  );
  verificationUrl.searchParams.set("user_code", body.user_code);
  return {
    deviceCode: body.device_code,
    userCode: body.user_code,
    verificationUrl: verificationUrl.href,
    expiresIn: Number(body.expires_in) || 1800,
    interval: Number(body.interval) || 5,
  };
}

export function toLoginToken(body: JsonRecord, refreshToken: string, now = Date.now()): YoutubeLoginToken | null {
  if (typeof body.access_token !== "string" || !body.access_token || !refreshToken) {
    return null;
  }
  return { accessToken: body.access_token, refreshToken, expiresAt: now + (Number(body.expires_in) || 3600) * 1000 };
}

export type DeviceLoginState =
  | { status: "waiting" }
  | { status: "slow_down" }
  | { status: "expired" }
  | { status: "denied" }
  | { status: "success"; token: YoutubeLoginToken };

export async function checkDeviceLogin(env: Env, deviceCode: string): Promise<DeviceLoginState> {
  const { clientId, clientSecret } = credentials(env);
  const { body } = await postForm(TOKEN_URL, {
    client_id: clientId,
    client_secret: clientSecret,
    device_code: deviceCode,
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
  });
  switch (errorOf(body)) {
    case "":
      break;
    case "authorization_pending":
      return { status: "waiting" };
    case "slow_down":
      return { status: "slow_down" };
    case "expired_token":
      return { status: "expired" };
    case "access_denied":
      return { status: "denied" };
    default:
      throw new YoutubeLoginError("检查登录状态失败", errorOf(body));
  }
  const token = toLoginToken(body, typeof body.refresh_token === "string" ? body.refresh_token : "");
  if (!token) {
    throw new YoutubeLoginError("登录成功但没有拿到令牌，请重试");
  }
  return { status: "success", token };
}

/** 用 refresh token 换新的 access token；refresh token 失效时抛 code 为 invalid_grant 的错误 */
export async function refreshLoginToken(env: Env, refreshToken: string): Promise<YoutubeLoginToken> {
  const { clientId, clientSecret } = credentials(env);
  const { body } = await postForm(TOKEN_URL, {
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const error = errorOf(body);
  if (error) {
    throw new YoutubeLoginError(error === "invalid_grant" ? "登录已失效，请重新登录" : "续期登录失败", error);
  }
  // Google 续期时一般不返回新的 refresh token，沿用旧的
  const token = toLoginToken(body, typeof body.refresh_token === "string" ? body.refresh_token : refreshToken);
  if (!token) {
    throw new YoutubeLoginError("续期登录失败");
  }
  return token;
}
