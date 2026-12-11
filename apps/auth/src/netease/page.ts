import { html, raw } from "hono/html";

const STYLE = `
:root { color-scheme: light dark; --accent: #e60026; --muted: #8a8a8e; --card: rgba(127,127,127,.08); }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 16px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif; }
main { width: min(360px, 100% - 32px); padding: 28px 24px; border-radius: 20px; background: var(--card); text-align: center; }
h1 { margin: 0 0 4px; font-size: 20px; }
.hint { margin: 0 0 20px; color: var(--muted); font-size: 14px; }
.tabs { display: flex; gap: 4px; padding: 4px; margin-bottom: 20px; border-radius: 12px; background: var(--card); }
.tabs button { flex: 1; padding: 8px; border: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.tabs button[aria-selected="true"] { background: var(--accent); color: #fff; }
.qr { width: 200px; height: 200px; margin: 0 auto 12px; padding: 8px; border-radius: 12px; background: #fff; }
.qr svg { width: 100%; height: 100%; }
form { display: grid; gap: 10px; text-align: left; }
.row { display: flex; gap: 8px; }
input { width: 100%; min-width: 0; padding: 10px 12px; border: 1px solid rgba(127,127,127,.35); border-radius: 10px; background: transparent; color: inherit; font: inherit; }
#cc { width: 72px; flex: none; }
button.primary, button.secondary { padding: 10px 14px; border-radius: 10px; font: inherit; cursor: pointer; white-space: nowrap; }
button.primary { border: 0; background: var(--accent); color: #fff; }
button.secondary { border: 1px solid var(--accent); background: transparent; color: var(--accent); }
button:disabled { opacity: .5; cursor: default; }
.status { min-height: 1.5em; margin: 12px 0 0; font-size: 14px; color: var(--muted); }
.status.error { color: var(--accent); }
[hidden] { display: none !important; }
`;

const SCRIPT = `
const callback = new URLSearchParams(location.search).get("callback") || "";
const $ = (id) => document.getElementById(id);
const panels = { qr: $("panel-qr"), sms: $("panel-sms") };
let pollTimer = 0;
let cooldownTimer = 0;

function setStatus(el, text, isError) {
  el.textContent = text;
  el.classList.toggle("error", Boolean(isError));
}

async function api(path, init) {
  const res = await fetch("/netease/api" + path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "请求失败（" + res.status + "）");
  return data;
}

function finish(redirect, statusEl) {
  clearTimeout(pollTimer);
  setStatus(statusEl, "登录成功，正在返回 Rex…");
  location.href = redirect;
}

function selectTab(name) {
  for (const [key, panel] of Object.entries(panels)) {
    panel.hidden = key !== name;
    $("tab-" + key).setAttribute("aria-selected", String(key === name));
  }
  clearTimeout(pollTimer);
  if (name === "qr") startQr();
}

async function startQr() {
  const status = $("qr-status");
  $("qr-refresh").hidden = true;
  $("qr-image").innerHTML = "";
  setStatus(status, "正在获取二维码…");
  try {
    const { key, svg } = await api("/qr", { method: "POST" });
    $("qr-image").innerHTML = svg;
    setStatus(status, "打开网易云音乐 App 扫一扫");
    poll(key);
  } catch (err) {
    setStatus(status, err.message, true);
    $("qr-refresh").hidden = false;
  }
}

function poll(key) {
  const status = $("qr-status");
  pollTimer = setTimeout(async () => {
    try {
      const data = await api("/qr/" + encodeURIComponent(key) + "?callback=" + encodeURIComponent(callback));
      if (data.status === "success") return finish(data.redirect, status);
      if (data.status === "expired") {
        setStatus(status, "二维码已过期", true);
        $("qr-refresh").hidden = false;
        return;
      }
      if (data.status === "scanned") setStatus(status, (data.nickname ? data.nickname + "，" : "") + "请在手机上确认登录");
      poll(key);
    } catch (err) {
      setStatus(status, err.message, true);
      $("qr-refresh").hidden = false;
    }
  }, 2000);
}

function startCooldown(seconds) {
  const btn = $("sms-send");
  btn.disabled = true;
  const tick = () => {
    if (seconds <= 0) {
      btn.disabled = false;
      btn.textContent = "获取验证码";
      return;
    }
    btn.textContent = seconds-- + " 秒后重发";
    cooldownTimer = setTimeout(tick, 1000);
  };
  tick();
}

function smsBody(extra) {
  return { phone: $("phone").value.trim(), countryCode: $("cc").value.trim().replace(/^\\+/, "") || "86", ...extra };
}

$("sms-send").addEventListener("click", async () => {
  const status = $("sms-status");
  setStatus(status, "正在发送验证码…");
  try {
    await api("/sms/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(smsBody()) });
    setStatus(status, "验证码已发送");
    startCooldown(60);
    $("captcha").focus();
  } catch (err) {
    setStatus(status, err.message, true);
  }
});

$("panel-sms").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = $("sms-status");
  const submit = $("sms-login");
  submit.disabled = true;
  setStatus(status, "正在登录…");
  try {
    const data = await api("/sms/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(smsBody({ captcha: $("captcha").value.trim(), callback })),
    });
    finish(data.redirect, status);
  } catch (err) {
    setStatus(status, err.message, true);
    submit.disabled = false;
  }
});

$("tab-qr").addEventListener("click", () => selectTab("qr"));
$("tab-sms").addEventListener("click", () => selectTab("sms"));
$("qr-refresh").addEventListener("click", startQr);
// 手机上没法用网易云 App 扫自己屏幕上的码，默认用验证码登录
selectTab(matchMedia("(pointer: coarse)").matches ? "sms" : "qr");
`;

export function loginPage({ hasCallback }: { hasCallback: boolean }) {
  return html`<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>登录网易云音乐 · Rex</title>
    <style>${raw(STYLE)}</style>
  </head>
  <body>
    <main>
      <h1>登录网易云音乐</h1>
      ${
        hasCallback
          ? html`<p class="hint">登录后会自动回到 Rex，Cookie 只保存在你的设备上</p>
      <div class="tabs" role="tablist">
        <button id="tab-qr" role="tab" type="button">扫码登录</button>
        <button id="tab-sms" role="tab" type="button">验证码登录</button>
      </div>
      <section id="panel-qr" hidden>
        <div class="qr" id="qr-image"></div>
        <button class="secondary" id="qr-refresh" type="button" hidden>刷新二维码</button>
        <p class="status" id="qr-status"></p>
      </section>
      <form id="panel-sms" hidden>
        <div class="row">
          <input id="cc" inputmode="numeric" value="+86" aria-label="国家区号" />
          <input id="phone" inputmode="numeric" autocomplete="tel-national" placeholder="手机号" required />
        </div>
        <div class="row">
          <input id="captcha" inputmode="numeric" autocomplete="one-time-code" placeholder="验证码" required />
          <button class="secondary" id="sms-send" type="button">获取验证码</button>
        </div>
        <button class="primary" id="sms-login" type="submit">登录</button>
        <p class="status" id="sms-status"></p>
      </form>
      <script>${raw(SCRIPT)}</script>`
          : html`<p class="hint">请在 Rex 的网易云音乐插件设置里点「登录网易云音乐」打开这个页面。</p>`
      }
    </main>
  </body>
</html>`;
}
