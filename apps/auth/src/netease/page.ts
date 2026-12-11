import { html, raw } from "hono/html";

// web.css 整体在 @layer ui-sdk 里，这里的样式不进 layer，天然覆盖它的默认外观
const STYLE = `
:root {
  color-scheme: light dark;
  --brand: #ec4141;
  --brand-strong: #d63031;
  --ui-primary: var(--brand);
  --ui-primary-foreground: #fff;
  --ui-ring: color-mix(in oklab, var(--brand) 22%, transparent);
  --ui-ring-border: var(--brand);
  --ui-radius: 12px;
  --page: light-dark(#f5f5f7, #0b0b0d);
  --card: light-dark(#fff, #17171a);
  --soft: light-dark(#f2f2f5, #232328);
  --raised: light-dark(#fff, #3a3a41);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 24px 16px;
  background:
    radial-gradient(60% 45% at 50% 0%, color-mix(in oklab, var(--brand) 16%, transparent), transparent 70%),
    var(--page);
  color: var(--ui-foreground);
  font: 15px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
}
main {
  width: 100%;
  max-width: 400px;
  padding: 32px 28px 24px;
  border-radius: 24px;
  background: var(--card);
  box-shadow: 0 1px 2px rgb(0 0 0 / 4%), 0 12px 40px rgb(0 0 0 / 8%);
}
header { text-align: center; margin-bottom: 24px; }
.logo {
  width: 52px; height: 52px; margin: 0 auto 14px;
  display: grid; place-items: center;
  border-radius: 16px;
  background: linear-gradient(140deg, #ff6b6b, var(--brand-strong));
  box-shadow: 0 8px 20px color-mix(in oklab, var(--brand) 35%, transparent);
  color: #fff;
}
h1 { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: 0.01em; }
.sub { margin: 6px 0 0; color: var(--ui-muted-foreground); font-size: 14px; }

/* 胶囊式切换 */
ui-tabs-list {
  display: flex; gap: 4px; padding: 4px; margin-bottom: 24px;
  border: 0; border-radius: 14px; background: var(--soft);
}
ui-tabs-tab { display: contents; }
ui-tabs-tab > button {
  flex: 1; display: inline-flex; align-items: center; background: none; cursor: pointer; font: inherit; height: 38px; margin: 0; justify-content: center;
  border: 0; border-radius: 10px;
  color: var(--ui-muted-foreground); font-size: 14px; font-weight: 550;
  transition: background .2s, color .2s, box-shadow .2s;
}
ui-tabs-tab > button[data-selected] {
  background: var(--raised); color: var(--ui-foreground);
  box-shadow: 0 1px 3px rgb(0 0 0 / 10%);
}
ui-tabs-panel { display: block; }
ui-tabs-panel:not([hidden]) { padding: 0; }
/* 升级前两个面板都会露出来，先藏住 */
ui-tabs-panel:not([data-slot]) { display: none; }

/* 扫码 */
.qr-wrap {
  position: relative; width: 212px; height: 212px; margin: 0 auto;
  padding: 12px; border-radius: 20px; background: #fff;
  border: 1px solid light-dark(#ececf0, transparent);
}
.qr-wrap svg { display: block; width: 100%; height: 100%; }
.qr-overlay {
  position: absolute; inset: 0; display: none;
  flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  border-radius: inherit; text-align: center; font-size: 14px; font-weight: 550; color: #1d1d1f;
  background: rgb(255 255 255 / 88%); backdrop-filter: blur(3px);
}
.qr-wrap:not([data-state="ready"]) .qr-overlay { display: flex; }
.qr-overlay > * { display: none; }
.qr-wrap[data-state="loading"] .on-loading,
.qr-wrap[data-state="scanned"] .on-scanned,
.qr-wrap:is([data-state="expired"], [data-state="error"]) .on-expired { display: flex; }
.on-scanned, .on-expired { flex-direction: column; align-items: center; gap: 8px; }
.check {
  width: 44px; height: 44px; display: grid; place-items: center;
  border-radius: 50%; background: #34c759; color: #fff;
}
.qr-tip { margin: 18px 0 0; text-align: center; font-size: 14px; color: var(--ui-muted-foreground); }
.qr-tip b { color: var(--ui-foreground); font-weight: 600; }

/* 表单 */
form { display: grid; gap: 18px; }
.label-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
[data-slot="field-label"] { font-size: 13px; font-weight: 600; color: var(--ui-foreground); }
.label-row [data-slot="field-label"] { margin: 0; }
ui-field > [data-slot="field-label"] { margin-bottom: 8px; }
.phone, .code {
  display: flex; align-items: center; height: 48px; padding: 0 14px;
  border: 1px solid transparent; border-radius: 12px; background: var(--soft);
  transition: border-color .15s, box-shadow .15s, background .15s;
}
.phone:focus-within, .code:focus-within { border-color: var(--brand); background: var(--card); box-shadow: 0 0 0 4px var(--ui-ring); }
.phone input, .code input {
  min-width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: transparent;
  color: inherit; font: inherit; font-size: 16px;
}
.phone input:focus-visible, .code input:focus-visible { outline: 0; box-shadow: none; }
.phone .cc { width: 3.2em; flex: none; }
.code input { flex: 1; }
/* 只给输入的数字加字距，占位文字保持正常 */
.code input:not(:placeholder-shown) { letter-spacing: 0.15em; }
.phone .divider { width: 1px; height: 18px; margin: 0 12px; background: var(--ui-border); }
.phone #phone { flex: 1; }

.btn-link {
  padding: 0; border: 0; background: none; cursor: pointer;
  color: var(--brand); font: inherit; font-size: 13px; font-weight: 600;
}
.btn-link:is([data-disabled], [aria-disabled="true"]) { color: var(--ui-muted-foreground); cursor: default; }
.btn-primary, .btn-ghost {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 48px; padding: 0 20px; border: 0; border-radius: 12px; cursor: pointer;
  font: inherit; font-size: 16px; font-weight: 600;
  transition: filter .15s, transform .1s, opacity .15s;
}
.btn-primary {
  width: 100%; color: #fff;
  background: linear-gradient(180deg, #f25a5a, var(--brand-strong));
  box-shadow: 0 6px 16px color-mix(in oklab, var(--brand) 30%, transparent);
}
.btn-ghost { height: 36px; padding: 0 16px; font-size: 14px; color: #fff; background: #1d1d1f; }
.btn-primary:hover, .btn-ghost:hover { filter: brightness(1.06); }
.btn-primary:active, .btn-ghost:active { transform: scale(0.98); }
.btn-primary[data-pending]::before, .spinner {
  content: ""; width: 18px; height: 18px; border-radius: 50%;
  border: 2px solid currentColor; border-right-color: transparent;
  animation: spin .7s linear infinite;
}
.spinner { width: 28px; height: 28px; border-width: 3px; color: var(--brand); }
@keyframes spin { to { transform: rotate(360deg); } }

.status { min-height: 20px; margin: 14px 0 0; font-size: 13px; text-align: center; color: var(--ui-muted-foreground); }
.status[data-error] { color: var(--ui-destructive); }
footer {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--ui-border);
  font-size: 12px; color: var(--ui-muted-foreground);
}
.empty { margin: 0; text-align: center; color: var(--ui-muted-foreground); font-size: 14px; }
@media (max-width: 420px) {
  body { place-items: start center; padding-top: 8vh; }
  main { padding: 28px 20px 20px; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation-duration: 2s !important; } }
`;

const SCRIPT = `
const callback = new URLSearchParams(location.search).get("callback") || "";
const $ = (id) => document.getElementById(id);
const tabs = $("tabs");
const qrWrap = $("qr-wrap");
let pollTimer = 0;
// 每次开始或停止扫码都换一个序号；已发出的请求取消不了，回来时序号对不上就丢弃
let qrAttempt = 0;

function setStatus(el, text, isError) {
  el.textContent = text;
  el.toggleAttribute("data-error", Boolean(isError));
}

async function api(path, init) {
  const res = await fetch("/netease/api" + path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "请求失败（" + res.status + "）");
  return data;
}

function postJson(path, body) {
  return api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

function finish(redirect, statusEl) {
  clearTimeout(pollTimer);
  setStatus(statusEl, "登录成功，正在返回 Rex…");
  location.href = redirect;
}

// ---- 扫码登录 ----
function qrState(state, message) {
  qrWrap.dataset.state = state;
  if (message) $("qr-message").textContent = message;
}

function stopQr() {
  qrAttempt++;
  clearTimeout(pollTimer);
}

async function startQr() {
  stopQr();
  const attempt = qrAttempt;
  qrState("loading");
  setStatus($("qr-status"), "");
  try {
    const { key, svg } = await api("/qr", { method: "POST" });
    if (attempt !== qrAttempt) return;
    $("qr-image").innerHTML = svg;
    qrState("ready");
    poll(key, attempt);
  } catch (err) {
    if (attempt !== qrAttempt) return;
    qrState("error", "二维码加载失败");
    setStatus($("qr-status"), err.message, true);
  }
}

function poll(key, attempt) {
  pollTimer = setTimeout(async () => {
    try {
      const data = await api("/qr/" + encodeURIComponent(key) + "?callback=" + encodeURIComponent(callback));
      if (attempt !== qrAttempt) return;
      if (data.status === "success") return finish(data.redirect, $("qr-status"));
      if (data.status === "expired") return qrState("expired", "二维码已过期");
      if (data.status === "scanned") {
        qrState("scanned");
        $("qr-nickname").textContent = data.nickname ? data.nickname + "，" : "";
      }
      poll(key, attempt);
    } catch (err) {
      if (attempt !== qrAttempt) return;
      qrState("error", "网络出了点问题");
      setStatus($("qr-status"), err.message, true);
    }
  }, 2000);
}

$("qr-refresh").addEventListener("action", (event) => event.detail.waitUntil(startQr()));

// ---- 验证码登录 ----
function smsBody(extra) {
  return { phone: $("phone").value.trim(), countryCode: $("cc").value.trim().replace(/^\\+/, "") || "86", ...extra };
}

function startCooldown(seconds) {
  const wrapper = $("sms-send");
  const label = wrapper.querySelector("button");
  wrapper.setAttribute("disabled", "");
  const tick = () => {
    if (seconds <= 0) {
      wrapper.removeAttribute("disabled");
      label.textContent = "重新获取";
      return;
    }
    label.textContent = seconds-- + " 秒后重新获取";
    setTimeout(tick, 1000);
  };
  tick();
}

async function sendCaptcha() {
  const status = $("sms-status");
  setStatus(status, "");
  try {
    await postJson("/sms/send", smsBody());
    setStatus(status, "验证码已发送，请留意短信");
    startCooldown(60);
    $("captcha").focus();
  } catch (err) {
    setStatus(status, err.message, true);
  }
}

async function login() {
  const status = $("sms-status");
  setStatus(status, "");
  try {
    const data = await postJson("/sms/login", smsBody({ captcha: $("captcha").value.trim(), callback }));
    finish(data.redirect, status);
  } catch (err) {
    setStatus(status, err.message, true);
  }
}

$("sms-send").addEventListener("action", (event) => event.detail.waitUntil(sendCaptcha()));
$("sms-login").addEventListener("action", (event) => event.detail.waitUntil(login()));
$("sms-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("sms-login").querySelector("button").click();
});

// ---- 切换登录方式 ----
tabs.addEventListener("valuechange", (event) => {
  if (event.detail.value === "qr") startQr();
  else stopQr();
});
if (tabs.getAttribute("default-value") === "qr") startQr();
`;

const NOTE_ICON = raw(
  `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
);
const CHECK_ICON = raw(
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
);
const LOCK_ICON = raw(
  `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
);

export function loginPage({ hasCallback }: { hasCallback: boolean }) {
  return html`<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="robots" content="noindex" />
    <title>登录网易云音乐 · Rex</title>
    <link rel="stylesheet" href="/web.css" />
    <script type="module" src="/web.js"></script>
    <style>${raw(STYLE)}</style>
  </head>
  <body>
    <main>
      <header>
        <div class="logo">${NOTE_ICON}</div>
        <h1>登录网易云音乐</h1>
        <p class="sub">登录后会自动回到 Rex</p>
      </header>
      ${
        hasCallback
          ? html`<ui-tabs id="tabs" default-value="qr">
        <ui-tabs-list aria-label="登录方式">
          <ui-tabs-tab value="qr"><button type="button">扫码登录</button></ui-tabs-tab>
          <ui-tabs-tab value="sms"><button type="button">验证码登录</button></ui-tabs-tab>
        </ui-tabs-list>
        <ui-tabs-panel value="qr">
          <div class="qr-wrap" id="qr-wrap" data-state="loading">
            <div id="qr-image"></div>
            <div class="qr-overlay" role="status">
              <span class="on-loading"><span class="spinner"></span></span>
              <span class="on-scanned">
                <span class="check">${CHECK_ICON}</span>
                <span><span id="qr-nickname"></span>请在手机上确认登录</span>
              </span>
              <span class="on-expired">
                <span id="qr-message">二维码已过期</span>
                <ui-button id="qr-refresh"><button class="btn-ghost">刷新二维码</button></ui-button>
              </span>
            </div>
          </div>
          <p class="qr-tip">打开 <b>网易云音乐 App</b>，用「扫一扫」扫描二维码</p>
          <p class="status" id="qr-status"></p>
        </ui-tabs-panel>
        <ui-tabs-panel value="sms">
          <form id="sms-form" novalidate>
            <ui-field>
              <ui-field-label>手机号</ui-field-label>
              <div class="phone">
                <ui-input><input id="cc" class="cc" inputmode="numeric" value="+86" aria-label="国家或地区区号" /></ui-input>
                <span class="divider"></span>
                <ui-input><input id="phone" aria-label="手机号" inputmode="numeric" autocomplete="tel-national" placeholder="请输入手机号" required /></ui-input>
              </div>
            </ui-field>
            <ui-field>
              <div class="label-row">
                <ui-field-label>验证码</ui-field-label>
                <ui-button id="sms-send"><button class="btn-link">获取验证码</button></ui-button>
              </div>
              <div class="code">
                <ui-input><input id="captcha" aria-label="验证码" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="请输入短信验证码" required /></ui-input>
              </div>
            </ui-field>
            <ui-button id="sms-login" pending-announcement="正在登录"><button class="btn-primary">登录</button></ui-button>
          </form>
          <p class="status" id="sms-status" role="status"></p>
        </ui-tabs-panel>
      </ui-tabs>
      <script>
        // 在组件升级前定好默认标签：手机上没法用网易云 App 扫自己屏幕上的码，默认用验证码登录
        if (matchMedia("(pointer: coarse)").matches) document.getElementById("tabs").setAttribute("default-value", "sms");
      </script>
      <script type="module">${raw(SCRIPT)}</script>`
          : html`<p class="empty">请在 Rex 的网易云音乐插件设置里点「登录网易云音乐」打开这个页面。</p>`
      }
      <footer>${LOCK_ICON}登录信息只保存在你的设备上</footer>
    </main>
  </body>
</html>`;
}
