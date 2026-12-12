import type { FC, PropsWithChildren } from "hono/jsx";
import { Link, Script, ViteClient } from "vite-ssr-components/hono";

const MusicIcon = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
);

const CheckIcon = () => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="3"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const LockIcon = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const Layout: FC<PropsWithChildren> = ({ children }) => (
  <html lang="zh-CN">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <meta name="robots" content="noindex" />
      <title>登录网易云音乐 · Rex</title>
      <script defer src="https://u.baran.wang/script.js" data-website-id="cdbb8147-72e1-42bb-8a96-664d489f98ac" />
      <ViteClient />
      <Link href="/src/netease/browser/login.css" rel="stylesheet" />
    </head>
    <body>
      <main>
        <header>
          <div class="logo">
            <MusicIcon />
          </div>
          <h1>登录网易云音乐</h1>
          <p class="sub">登录后会自动回到 Rex</p>
        </header>
        {children}
        <footer>
          <LockIcon />
          登录信息只保存在你的设备上
        </footer>
      </main>
    </body>
  </html>
);

const QrPanel = () => (
  <ui-tabs-panel value="qr">
    <div class="qr-wrap" id="qr-wrap" data-state="loading">
      <div id="qr-image" />
      <div class="qr-overlay" role="status">
        <span class="on-loading">
          <span class="spinner" />
        </span>
        <span class="on-scanned">
          <span class="check">
            <CheckIcon />
          </span>
          <span>
            <span id="qr-nickname" />
            请在手机上确认登录
          </span>
        </span>
        <span class="on-expired">
          <span id="qr-message">二维码已过期</span>
          <ui-button id="qr-refresh">
            <button type="button" class="btn-ghost">
              刷新二维码
            </button>
          </ui-button>
        </span>
      </div>
    </div>
    <p class="qr-tip">
      打开 <b>网易云音乐 App</b>，用「扫一扫」扫描二维码
    </p>
    <p class="status" id="qr-status" />
  </ui-tabs-panel>
);

const SmsPanel = () => (
  <ui-tabs-panel value="sms">
    <form id="sms-form" novalidate>
      <ui-field>
        <ui-field-label>手机号</ui-field-label>
        <div class="phone">
          <ui-input>
            <input id="cc" class="cc" inputmode="numeric" value="+86" aria-label="国家或地区区号" />
          </ui-input>
          <span class="divider" />
          <ui-input>
            <input
              id="phone"
              aria-label="手机号"
              inputmode="numeric"
              autocomplete="tel-national"
              placeholder="请输入手机号"
              required
            />
          </ui-input>
        </div>
      </ui-field>
      <ui-field>
        <div class="label-row">
          <ui-field-label>验证码</ui-field-label>
          <ui-button id="sms-send">
            <button type="button" class="btn-link">
              获取验证码
            </button>
          </ui-button>
        </div>
        <div class="code">
          <ui-input>
            <input
              id="captcha"
              aria-label="验证码"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength={8}
              placeholder="请输入短信验证码"
              required
            />
          </ui-input>
        </div>
      </ui-field>
      <ui-button id="sms-login" pending-announcement="正在登录">
        <button type="submit" class="btn-primary">
          登录
        </button>
      </ui-button>
    </form>
    <p class="status" id="sms-status" role="status" />
  </ui-tabs-panel>
);

export const LoginPage: FC<{ hasCallback: boolean }> = ({ hasCallback }) => (
  <Layout>
    {hasCallback ? (
      <>
        <ui-tabs default-value="qr">
          <ui-tabs-list aria-label="登录方式">
            <ui-tabs-tab value="qr">
              <button type="button">扫码登录</button>
            </ui-tabs-tab>
            <ui-tabs-tab value="sms">
              <button type="button">验证码登录</button>
            </ui-tabs-tab>
          </ui-tabs-list>
          <QrPanel />
          <SmsPanel />
        </ui-tabs>
        <Script src="/src/netease/browser/login.ts" />
      </>
    ) : (
      <p class="empty">请在 Rex 的网易云音乐插件设置里点「登录网易云音乐」打开这个页面。</p>
    )}
  </Layout>
);
