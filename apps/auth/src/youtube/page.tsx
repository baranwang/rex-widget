import type { FC } from "hono/jsx";
import { Link, Script, ViteClient } from "vite-ssr-components/hono";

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

const CopyIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);

const DevicePanel = () => (
  <>
    <section class="code-card">
      <div class="qr-wrap" id="qr-wrap" data-state="loading">
        <div id="qr-image" />
        <div class="qr-overlay" role="status">
          <span class="on-loading">
            <span class="spinner" />
          </span>
          <span class="on-expired">
            <span id="qr-message">登录代码已过期</span>
            <ui-button id="qr-refresh">
              <button type="button" class="btn-ghost">
                重新获取
              </button>
            </ui-button>
          </span>
        </div>
      </div>
      <p class="code-hint">扫码，或在 google.com/device 输入</p>
      <p class="user-code" id="user-code">
        ····-····
      </p>
      <button type="button" class="btn-copy" id="copy-code" disabled>
        <CopyIcon />
        <span id="copy-label">复制</span>
      </button>
    </section>
    <a id="verify-link" class="btn-primary" href="https://www.google.com/device" target="_blank" rel="noreferrer">
      <span id="verify-label">打开 google.com/device</span>
    </a>
    <p class="status" id="qr-status" role="status" />
    <ol class="steps">
      <li>另一台设备扫码；只有这台手机就点上面的按钮，代码已经填好</li>
      <li>登录 Google 账号，允许访问 YouTube</li>
      <li>回到 Rex 的这一页，会自动完成登录</li>
    </ol>
  </>
);

export const LoginPage: FC<{ hasCallback: boolean }> = ({ hasCallback }) => (
  <html lang="zh-CN">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <meta name="robots" content="noindex" />
      <title>登录 YouTube Music · Rex</title>
      <script defer src="https://u.baran.wang/script.js" data-website-id="cdbb8147-72e1-42bb-8a96-664d489f98ac" />
      <ViteClient />
      <Link href="/src/youtube/browser/login.css" rel="stylesheet" />
    </head>
    <body>
      <main>
        <header>
          {/* 和插件 iconurl 用同一张图 */}
          <img
            class="logo logo-img"
            src="https://music.youtube.com/img/favicon_144.png"
            alt=""
            width="52"
            height="52"
          />
          <h1>登录 YouTube Music</h1>
          <p class="sub">用 Google 设备授权登录，不经手你的密码</p>
        </header>
        {hasCallback ? (
          <>
            <DevicePanel />
            <Script src="/src/youtube/browser/login.ts" />
          </>
        ) : (
          <p class="empty">请在 Rex 的 YouTube Music 插件设置里点「登录 YouTube Music」打开这个页面。</p>
        )}
        <footer>
          <LockIcon />
          登录信息只保存在你的设备上
        </footer>
      </main>
    </body>
  </html>
);
