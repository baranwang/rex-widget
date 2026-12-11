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

function setStatus(text: string, isError = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", isError);
}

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

async function start() {
  attempt++;
  clearTimeout(timer);
  const current = attempt;
  show("loading");
  setStatus("");
  try {
    const login = await api<DeviceResponse>("/device");
    if (current !== attempt) return;
    image.innerHTML = login.svg;
    userCode.textContent = login.userCode;
    verifyLink.href = login.verificationUrl;
    show("ready");
    poll(login.deviceCode, login.interval * 1000, current);
  } catch (err) {
    if (current !== attempt) return;
    show("error", "登录代码获取失败");
    setStatus(errorMessage(err), true);
  }
}

function poll(deviceCode: string, interval: number, current: number) {
  timer = window.setTimeout(async () => {
    try {
      const data = await api<PollResponse>("/device/poll", { deviceCode, callback });
      if (current !== attempt) return;
      if (data.status === "success" && data.redirect) {
        setStatus("登录成功，正在返回 Rex…");
        location.href = data.redirect;
        return;
      }
      if (data.status === "expired") return show("expired", "登录代码已过期");
      if (data.status === "denied") return show("expired", "已拒绝授权");
      // Google 要求放慢轮询时每次多等 5 秒
      poll(deviceCode, data.status === "slow_down" ? interval + 5000 : interval, current);
    } catch (err) {
      if (current !== attempt) return;
      show("error", "网络出了点问题");
      setStatus(errorMessage(err), true);
    }
  }, interval);
}

byId<UiButtonElement>("qr-refresh").addEventListener("action", (event) => event.detail.waitUntil(start()));

start();
