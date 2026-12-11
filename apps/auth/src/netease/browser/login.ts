import type { UiButtonElement } from "@ui-sdk/web/button";
import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/tabs";

type QrState = "loading" | "ready" | "scanned" | "expired" | "error";

interface QrStatusResponse {
  status: "waiting" | "scanned" | "expired" | "success";
  nickname?: string;
  redirect?: string;
}

const callback = new URLSearchParams(location.search).get("callback") ?? "";

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

function setStatus(el: HTMLElement, text: string, isError = false) {
  el.textContent = text;
  el.toggleAttribute("data-error", isError);
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/netease/api${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return api<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function finish(redirect: string, statusEl: HTMLElement) {
  qr.stop();
  setStatus(statusEl, "登录成功，正在返回 Rex…");
  location.href = redirect;
}

// ---- 扫码登录 ----

const qr = (() => {
  const wrap = byId("qr-wrap");
  const image = byId("qr-image");
  const message = byId("qr-message");
  const nickname = byId("qr-nickname");
  const status = byId("qr-status");
  let timer = 0;
  // 每次开始或停止都换一个序号；已发出的请求取消不了，回来时序号对不上就丢弃
  let attempt = 0;

  function show(state: QrState, text?: string) {
    wrap.dataset.state = state;
    if (text) message.textContent = text;
  }

  function stop() {
    attempt++;
    clearTimeout(timer);
  }

  async function start() {
    stop();
    const current = attempt;
    show("loading");
    setStatus(status, "");
    try {
      const { key, svg } = await api<{ key: string; svg: string }>("/qr", { method: "POST" });
      if (current !== attempt) return;
      image.innerHTML = svg;
      show("ready");
      poll(key, current);
    } catch (err) {
      if (current !== attempt) return;
      show("error", "二维码加载失败");
      setStatus(status, errorMessage(err), true);
    }
  }

  function poll(key: string, current: number) {
    timer = window.setTimeout(async () => {
      try {
        const data = await api<QrStatusResponse>(
          `/qr/${encodeURIComponent(key)}?callback=${encodeURIComponent(callback)}`,
        );
        if (current !== attempt) return;
        if (data.status === "success" && data.redirect) return finish(data.redirect, status);
        if (data.status === "expired") return show("expired", "二维码已过期");
        if (data.status === "scanned") {
          show("scanned");
          nickname.textContent = data.nickname ? `${data.nickname}，` : "";
        }
        poll(key, current);
      } catch (err) {
        if (current !== attempt) return;
        show("error", "网络出了点问题");
        setStatus(status, errorMessage(err), true);
      }
    }, 2000);
  }

  byId<UiButtonElement>("qr-refresh").addEventListener("action", (event) => event.detail.waitUntil(start()));

  return { start, stop };
})();

// ---- 验证码登录 ----

(() => {
  const phone = byId<HTMLInputElement>("phone");
  const countryCode = byId<HTMLInputElement>("cc");
  const captcha = byId<HTMLInputElement>("captcha");
  const send = byId<UiButtonElement>("sms-send");
  const login = byId<UiButtonElement>("sms-login");
  const status = byId("sms-status");

  const body = (extra?: Record<string, string>) => ({
    phone: phone.value.trim(),
    countryCode: countryCode.value.trim().replace(/^\+/, "") || "86",
    ...extra,
  });

  function cooldown(seconds: number) {
    const label = send.querySelector("button");
    if (!label) return;
    send.setAttribute("disabled", "");
    const tick = () => {
      if (seconds <= 0) {
        send.removeAttribute("disabled");
        label.textContent = "重新获取";
        return;
      }
      label.textContent = `${seconds--} 秒后重新获取`;
      setTimeout(tick, 1000);
    };
    tick();
  }

  async function sendCaptcha() {
    setStatus(status, "");
    try {
      await postJson("/sms/send", body());
      setStatus(status, "验证码已发送，请留意短信");
      cooldown(60);
      captcha.focus();
    } catch (err) {
      setStatus(status, errorMessage(err), true);
    }
  }

  async function submit() {
    setStatus(status, "");
    try {
      const data = await postJson<{ redirect: string }>(
        "/sms/login",
        body({ captcha: captcha.value.trim(), callback }),
      );
      finish(data.redirect, status);
    } catch (err) {
      setStatus(status, errorMessage(err), true);
    }
  }

  send.addEventListener("action", (event) => event.detail.waitUntil(sendCaptcha()));
  login.addEventListener("action", (event) => event.detail.waitUntil(submit()));
  // 回车会点到提交按钮、触发上面的 action；这里只拦住浏览器自己的表单跳转
  byId<HTMLFormElement>("sms-form").addEventListener("submit", (event) => event.preventDefault());
})();

// ---- 切换登录方式 ----

const tabs = document.querySelector("ui-tabs");
if (tabs) {
  // 手机上没法用网易云 App 扫自己屏幕上的码，默认用验证码登录
  if (matchMedia("(pointer: coarse)").matches) tabs.value = "sms";
  tabs.addEventListener("valuechange", (event) => {
    if (event.detail.value === "qr") qr.start();
    else qr.stop();
  });
  if (tabs.value === "qr") qr.start();
}
