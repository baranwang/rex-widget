# YouTube Music 插件 (@rexnow/youtube-music)

[![NPM Version](https://img.shields.io/npm/v/@rexnow/youtube-music)](https://www.npmjs.com/package/@rexnow/youtube-music)
[![License](https://img.shields.io/npm/l/@rexnow/youtube-music)](https://github.com/baranwang/rex-widget)

面向 Rex `0.0.7+` 原生音乐体验的 YouTube Music 模块（`contentType: "music"`），支持无需本地 `ffmpeg` / `yt-dlp` 的直接音频流播放。

> 免责声明：本插件与 YouTube / Google 无任何关联或背书，依赖 YouTube Music 私有接口，可能随上游变更而失效，仅供个人学习与使用。

## 功能特性

- **无需登录即可使用**：首页推荐、排行榜、新发行、流派与心情（原生 `musicGenres`）、电台（原生 `musicRadios`）、歌手资料与作品（原生 `musicArtists`）、搜索（歌曲/专辑/歌手/歌单）、专辑与歌单详情、直接音频播放。
- **可选登录**：在模块设置的「模块操作」里点「登录 YouTube Music」，用 Google 账号授权（设备码，Rex `0.1.0+`），令牌自动续期；也可以手动填入 `music.youtube.com` 的请求 Cookie（含 `SAPISID` / `__Secure-3PAPISID`），使用 `SAPISIDHASH` 认证。两者各管一摊：Google 登录的令牌只有 YouTube Music 的电视版接口认，所以登录后能看我喜欢的音乐、我的歌单和最近播放，公开内容照常匿名加载；个人首页推荐、关注的歌手和收听历史上报仍需要 Cookie。两者都有时优先用 Cookie。
- **直接音频播放**：主通道沿用 VisionOS 客户端获取无需签名解密的直链音频流，并在失败时自动回退 iOS 客户端；默认优先选择兼容性最佳的 `AAC (M4A)`，也支持在模块设置中切换 `Opus (WebM)`（自动指定 `playerType: "app"` 软解）或最高码率。
- **同步与纯文本歌词**：通过 Rex 独立字幕入口（`loadSubtitle`）提供 YouTube Music 原生歌词，有时间轴时转为标准 LRC，无时间戳时回退返回纯文本歌词。
- **多语言支持**：内置简体中文、繁体中文与英文界面词典，并根据 Rex 注入的 `language` 参数向 YouTube Music 请求对应语言目录。

## 安装使用

### 一键安装

[![Rex Widget](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Funpkg.com%2F%40rexnow%2Fyoutube-music%2Fpackage.json&query=%24.version&prefix=YouTube%20Music%20v&style=flat-square&label=Rex%20Widget&labelColor=black)](https://rexnow.tv/widget/?url=https://unpkg.com/@rexnow/youtube-music)

安装链接：<https://rexnow.tv/widget/?url=https://unpkg.com/@rexnow/youtube-music>

### 手动安装

在 Rex `0.0.7+` 的模块管理中导入以下 URL：

```text
https://unpkg.com/@rexnow/youtube-music
```

### 可选：登录

在 Rex `0.1.0+` 的模块设置里点「模块操作」→「登录 YouTube Music」，打开的页面会显示一个代码：用手机扫码或在任意设备打开 `google.com/device`，输入代码并授权，完成后自动回到 Rex。「退出登录」只清除本机保存的令牌，要彻底撤销请到 Google 账号的「第三方应用和服务」里移除授权。

### 可选：配置 Cookie

登录之外的备选方式，旧版 Rex 也能用：

1. 在桌面浏览器登录 [https://music.youtube.com](https://music.youtube.com)，打开开发者工具（`F12` / `Cmd+Option+I`）并切换到 **Network（网络）** 面板，筛选 `browse`（若列表为空，刷新页面或点击左侧「媒体库」）。
2. 以下两种方式任选其一，粘贴到 Rex 模块设置的「YouTube Music Cookie（可选）」中：
   - **直接粘贴 cURL（推荐）**：右键任意一条 `browse?prettyPrint=false` 请求 → **Copy → Copy as cURL (bash)**（Safari 为「拷贝为 cURL」），整段粘贴即可，插件会自动提取 Cookie 及账号头信息。
   - **复制 Cookie 值**：点开一条 `browse?prettyPrint=false` 请求 → **Headers → Request Headers** → 右键 `cookie` 这一行选择 **Copy value**，粘贴完整的 `key=value;` 键值对字符串：

```text
VISITOR_INFO1_LIVE=...; HSID=...; SSID=...; APISID=...; SAPISID=...; __Secure-1PSID=...; __Secure-3PSID=...; __Secure-3PAPISID=...
```

> 说明：需复制 Network 面板中的完整请求 Cookie（含 `HttpOnly` 会话字段，请勿使用 `document.cookie` 或仅填写单个 `SAPISID` 值）。保存后下拉刷新首页或进入「我的音乐库」即可生效；完整 Cookie 等同于 Google 登录凭证，请妥善保管。

## 开发

### 构建

```bash
pnpm --filter @rexnow/youtube-music build
```

### 测试

```bash
pnpm --filter @rexnow/youtube-music test
```

## 鸣谢

- [egoist/mygo-music-youtube-music](https://github.com/egoist/mygo-music-youtube-music)
