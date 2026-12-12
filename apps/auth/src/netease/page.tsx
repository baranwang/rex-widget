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
  <>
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
  </>
);

export const LoginPage: FC<{ hasCallback: boolean }> = ({ hasCallback }) => (
  <Layout>
    {hasCallback ? (
      <>
        <QrPanel />
        <Script src="/src/netease/browser/login.ts" />
      </>
    ) : (
      <p class="empty">请在 Rex 的网易云音乐插件设置里点「登录网易云音乐」打开这个页面。</p>
    )}
  </Layout>
);
