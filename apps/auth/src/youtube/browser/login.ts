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
const copyButton = byId<HTMLButtonElement>("copy-code");
const copyLabel = byId("copy-label");
const verifyLabel = byId("verify-label");
// 点过打开按钮（或从 Google 页面回来）后，等待状态直接显示在按钮上；没点过就是在另一台设备扫码，状态写在按钮下面
let opened = false;
let timer = 0;
// 每次重新获取都换一个序号；已发出的请求取消不了，回来时序号对不上就丢弃
let attempt = 0;

function show(state: QrState, text?: string) {
  wrap.dataset.state = state;
  if (text) message.textContent = text;
}

function setStatus(text: string, isError = false, pending = false) {
  delete status.dataset.countdown;
  status.textContent = text;
  status.toggleAttribute("data-error", isError);
  status.toggleAttribute("data-pending", pending);
}

// 代码的过期时间，等待时倒数给用户看
let deadline = 0;

function waitingText() {
  const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `等待授权 · 剩余 ${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
}

function say(text: string, countdown = false) {
  if (opened) {
    setStatus("");
    verifyLink.toggleAttribute("data-pending", true);
    verifyLabel.textContent = text;
  } else {
    setStatus(text, false, true);
  }
  if (countdown) (opened ? verifyLink : status).dataset.countdown = "";
  else delete verifyLink.dataset.countdown;
}

function setWaiting() {
  say(waitingText(), true);
}

function resetButton() {
  opened = false;
  verifyLink.removeAttribute("data-pending");
  delete verifyLink.dataset.countdown;
  verifyLabel.textContent = "打开 google.com/device";
}

setInterval(() => {
  if (verifyLink.dataset.countdown !== undefined) verifyLabel.textContent = waitingText();
  else if (status.dataset.countdown !== undefined) status.textContent = waitingText();
}, 1000);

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
  if (!saved) {
    show("loading");
    copyButton.disabled = true;
    resetButton();
  } else {
    // 有存下来的码说明是从 Google 页面回来的
    opened = true;
  }
  setStatus("");
  try {
    const login = saved ?? { ...(await api<DeviceResponse>("/device")), expiresAt: 0 };
    if (current !== attempt) return;
    deadline = saved ? saved.expiresAt : Date.now() + login.expiresIn * 1000;
    if (!saved) save({ ...login, expiresAt: deadline });
    image.innerHTML = login.svg;
    userCode.textContent = login.userCode;
    copyButton.disabled = false;
    verifyLink.href = login.verificationUrl;
    show("ready");
    if (saved) say("正在确认授权状态…");
    else setWaiting();
    // 恢复的码可能已经授权过了，立刻查一次
    poll(login.deviceCode, login.interval * 1000, current, saved ? 0 : login.interval * 1000);
  } catch (err) {
    if (current !== attempt) return;
    show("error", "登录代码获取失败");
    setStatus(errorMessage(err), true);
  }
}

// 当前在轮询的码；请求发出去时 inFlight 为真，回到前台时不能再并发换一次令牌，也不能丢掉这次的结果
let active: { deviceCode: string; interval: number; current: number } | null = null;
let inFlight = false;

function poll(deviceCode: string, interval: number, current: number, delay = interval) {
  active = { deviceCode, interval, current };
  timer = window.setTimeout(async () => {
    inFlight = true;
    try {
      const data = await api<PollResponse>("/device/poll", { deviceCode, callback });
      // 重新取码后旧请求才回来时，别把新请求的标记清掉
      if (current === attempt) inFlight = false;
      if (current !== attempt) return;
      if (data.status === "success" && data.redirect) {
        save(null);
        say("登录成功，正在返回 Rex…");
        location.href = data.redirect;
        return;
      }
      if (data.status === "expired" || data.status === "denied") {
        save(null);
        resetButton();
        setStatus("");
        return show("expired", data.status === "expired" ? "登录代码已过期" : "已拒绝授权");
      }
      setWaiting();
      // Google 要求放慢轮询时每次多等 5 秒
      poll(deviceCode, data.status === "slow_down" ? interval + 5000 : interval, current);
    } catch (err) {
      // 重新取码后旧请求才回来时，别把新请求的标记清掉
      if (current === attempt) inFlight = false;
      if (current !== attempt) return;
      resetButton();
      show("error", "网络出了点问题");
      setStatus(errorMessage(err), true);
    }
  }, delay);
}

// iOS 17+ 认 x-safari-https://，能让 Rex 之外的 Safari 打开 Google 页面，这一页留在 WebView 里继续查授权
const isIOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

verifyLink.addEventListener("click", (event) => {
  if (wrap.dataset.state !== "ready") return;
  opened = true;
  setWaiting();
  if (!isIOS) return;
  event.preventDefault();
  const url = verifyLink.href;
  // 后台时计时器会暂停，回到前台才触发；所以记下是否离开过，而不是只看触发那一刻在不在前台
  let left = false;
  const markLeft = () => {
    if (document.hidden) left = true;
  };
  document.addEventListener("visibilitychange", markLeft);
  location.href = url.replace(/^https:/, "x-safari-https:");
  // 跳到 Safari 时 Rex 会退到后台；1.5 秒后页面还在前台，说明 Rex 没把这个链接交给系统，退回在当前页打开
  setTimeout(() => {
    document.removeEventListener("visibilitychange", markLeft);
    if (!left && !document.hidden) location.href = url;
  }, 1500);
});

copyButton.addEventListener("click", async () => {
  const code = userCode.textContent ?? "";
  try {
    await navigator.clipboard.writeText(code);
    copyLabel.textContent = "已复制";
  } catch {
    // WebView 不给剪贴板权限时，选中代码让用户长按复制
    getSelection()?.selectAllChildren(userCode);
    copyLabel.textContent = "长按复制";
  }
  setTimeout(() => {
    copyLabel.textContent = "复制";
  }, 1500);
});

byId<UiButtonElement>("qr-refresh").addEventListener("action", (event) => event.detail.waitUntil(start(true)));

// 从 Google 页面返回：页面可能是从缓存里恢复的，或者只是切回前台。接着用同一个码立刻查一次；正在查就等它回来
function pollNow() {
  if (!active || inFlight || wrap.dataset.state !== "ready") return;
  clearTimeout(timer);
  opened = true;
  say("正在确认授权状态…");
  poll(active.deviceCode, active.interval, active.current, 0);
}

window.addEventListener("pageshow", (event) => {
  if (event.persisted) pollNow();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) pollNow();
});

start();
