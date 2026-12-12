# @rexnow/netease-music

## 0.4.3

### Patch Changes

- f7e2151: 修复退出或切换账号后，旧请求可能恢复已退出的登录、覆盖新账号或清除新登录的问题。切换账号后，旧请求不会再写入播放缓存或继续上报播放记录。

## 0.4.2

### Patch Changes

- f72b744: 登录页只保留扫码登录，去掉手机验证码登录

## 0.4.1

### Patch Changes

- 054741e: 扫码 / 验证码登录的 Cookie 每天自动续期一次，网易云下发的新 MUSIC_U 会写回登录 Cookie；续期发现登录已失效时自动退出，并提示重新登录。

## 0.4.0

### Minor Changes

- a28980f: 支持扫码 / 验证码登录：模块设置的「模块操作」新增「登录网易云音乐」和「退出登录」（需 Rex 引擎 0.1.0+）。登录页由统一登录 Worker（apps/auth）提供，登录后 Cookie 通过 rex://module-kv 直接写回模块存储，优先于手动填写的 Cookie；不支持 0.1.0 的客户端仍可手动填写 Cookie。

## 0.3.1

### Patch Changes

- f0fd4c6: Fix NetEase Cloud Music playback history scrobbling so played songs appear in Recent Play and Play Record: send sequential `startplay` and `play` EAPI weblog events to `clientlog.music.163.com` using the macOS client profile, normalize `sourceId`/`mainsite`/`mainsiteWeb`/`content`, and await scrobbling in parallel inside `loadSongDetail`.

## 0.3.0

### Minor Changes

- fd46b10: Add Featured Banners (`banners` / `loadBanners`) module supporting user-selectable NetEase client sources (`ipad`, `pc`, `iphone`, `android`), automatic filtering of non-playable web ads, full song/album/playlist/podcast metadata hydration, and wide `backdropPath` artwork.

## 0.2.1

### Patch Changes

- 95cfda3: Populate covers for all curated and high-quality music genre cards (with 24h cache and clean unwatermarked 500x500 artwork), and hydrate missing artist avatars inside genres and radios via Style Hall, Artist List, and batched `/api/batch` lookups (with 7d cache).

## 0.2.0

### Minor Changes

- e1626c5: Enrich NetEase Cloud Music Rex widget based on `NeteaseCloudMusicApi`: add native synced lyrics (`loadSubtitle` with bilingual LRC merging), Podcasts & Radio (`podcasts` + playable `ncm:dj:` episodes), SVIP Hi-Res audio tiers (`jyeffect`/`sky`/`dolby`/`vivid`/`jymaster`), dynamic cover (`albumMotionArtwork`), MV trailers, related songs/playlists, playlist clickable tags, scrobble reporting, Style Hall genres (`musicGenres`), Scene & Running FM (`musicRadios`), Artist charts/filters/biography, expanded My Library tabs, and enhanced Search (lyric search, voice search, and clickable Hot Search).
