import type { UiButtonElement } from "@ui-sdk/web/button";
import "@ui-sdk/web/button";

type QrState = "loading" | "ready" | "expired" | "error";

interface DeviceResponse {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
  svg: string;
}

interface PollResponse {
  status: "waiting" | "slow_down" | "expired" | "denied" | "success";
  redirect?: string;
}

const callback = new URLSearchParams(location.search).get("callback") ?? "";

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

const wrap = byId("qr-wrap");
const image = byId("qr-image");
const message = byId("qr-message");
const userCode = byId("user-code");
const verifyLink = byId<HTMLAnchorElement>("verify-link");
const status = byId("qr-status");
let timer = 0;
// 每次重新获取都换一个序号；已发出的请求取消不了，回来时序号对不上就丢弃
let attempt = 0;

function show(state: QrState, text?: string) {
  wrap.dataset.state = state;
  if (text) message.textContent = text;
}

function setStatus(text: string, isError = false, pending = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", isError);
  status.toggleAttribute("data-pending", pending);
}

const WAITING = "等待你在 Google 页面完成授权…";

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/youtube/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data as T;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Rex 的 WebView 里点开 Google 授权页会离开这一页：把设备码存下来，返回时接着轮询同一个码，而不是重新取一个
const STORE_KEY = "ytm-device-login";

interface SavedLogin extends DeviceResponse {
  expiresAt: number;
}

function loadSaved(): SavedLogin | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "null") as SavedLogin | null;
    return saved && saved.expiresAt - 10_000 > Date.now() ? saved : null;
  } catch {
    return null;
  }
}

function save(login: SavedLogin | null) {
  try {
    if (login) sessionStorage.setItem(STORE_KEY, JSON.stringify(login));
    else sessionStorage.removeItem(STORE_KEY);
  } catch {
    // 存不了就退回每次打开都取新码
  }
}

async function start(fresh = false) {
  attempt++;
  clearTimeout(timer);
  const current = attempt;
  const saved = fresh ? null : loadSaved();
  if (!saved) show("loading");
  setStatus("");
  try {
    const login = saved ?? { ...(await api<DeviceResponse>("/device")), expiresAt: 0 };
    if (current !== attempt) return;
    if (!saved) save({ ...login, expiresAt: Date.now() + login.expiresIn * 1000 });
    image.innerHTML = login.svg;
    userCode.textContent = login.userCode;
    verifyLink.href = login.verificationUrl;
    show("ready");
    setStatus(saved ? "正在确认授权状态…" : WAITING, false, true);
    // 恢复的码可能已经授权过了，立刻查一次
    poll(login.deviceCode, login.interval * 1000, current, saved ? 0 : login.interval * 1000);
  } catch (err) {
    if (current !== attempt) return;
    show("error", "登录代码获取失败");
    setStatus(errorMessage(err), true);
  }
}

function poll(deviceCode: string, interval: number, current: number, delay = interval) {
  timer = window.setTimeout(async () => {
    try {
      const data = await api<PollResponse>("/device/poll", { deviceCode, callback });
      if (current !== attempt) return;
      if (data.status === "success" && data.redirect) {
        save(null);
        setStatus("登录成功，正在返回 Rex…", false, true);
        location.href = data.redirect;
        return;
      }
      if (data.status === "expired" || data.status === "denied") {
        save(null);
        setStatus("");
        return show("expired", data.status === "expired" ? "登录代码已过期" : "已拒绝授权");
      }
      setStatus(WAITING, false, true);
      // Google 要求放慢轮询时每次多等 5 秒
      poll(deviceCode, data.status === "slow_down" ? interval + 5000 : interval, current);
    } catch (err) {
      if (current !== attempt) return;
      show("error", "网络出了点问题");
      setStatus(errorMessage(err), true);
    }
  }, delay);
}

byId<UiButtonElement>("qr-refresh").addEventListener("action", (event) => event.detail.waitUntil(start(true)));

// 从 Google 页面返回：页面可能是从缓存里恢复的（计时器已停），或者只是切回前台，都立刻接着查
window.addEventListener("pageshow", (event) => {
  if (event.persisted) start();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && wrap.dataset.state === "ready") start();
});

start();
