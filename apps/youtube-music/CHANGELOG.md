# @rexnow/youtube-music

## 0.4.2

### Patch Changes

- f7e2151: 修复退出或切换账号后，旧请求可能恢复已退出的登录、覆盖新账号或清除新登录的问题。切换账号后，旧请求不会再写入播放缓存或继续上报播放记录。
- 7790600: 修复播放音频流解析在代理 IP 触发人机校验（LOGIN_REQUIRED）或单客户端返回 UNPLAYABLE 时失败的问题：在匿名 VISIONOS 失败后自动按序回退到带 Cookie 的 VISIONOS、刷新 visitorData 后的匿名/带 Cookie IOS，补充 HLS 清单（hlsManifestUrl）回退，并将 VISIONOS 音频直链请求头 UA 统一为 VISION_UA。

## 0.4.1

### Patch Changes

- 48153a0: 修复用 Google 登录后首页、排行榜、新发行等全部加载失败的问题。YouTube Music 网页版接口不认 Google 登录令牌，带上就返回 400；现在公开内容一律匿名加载，登录令牌只用在认它的电视版接口上，用来读我喜欢的音乐、我的歌单、最近播放和私人歌单。手动填写的 Cookie 照旧走网页版接口，两者都有时优先用 Cookie；个人首页推荐、关注的歌手和收听历史上报仍需要 Cookie。

## 0.4.0

### Minor Changes

- 4bc367a: 新增「登录 YouTube Music」与「退出登录」模块操作：通过 rex-auth 统一登录服务用 Google 设备码授权，登录后优先于手动填写的 Cookie，access token 快过期时自动续期，授权失效时退回 Cookie 并提示重新登录。

## 0.3.0

### Minor Changes

- 006f3f5: Add YouTube Music native lyrics support via Rex's standalone subtitle entrypoint (`loadSubtitle`), returning synced LRC (when `cueRange` is present) and untimed plain text lyrics (`ANDROID_MUSIC` / `WEB_REMIX`) encoded as UTF-8 base64 `data:` URIs.

## 0.2.1

### Patch Changes

- ffa1717: Support pasting DevTools `Copy as cURL` / Request Headers directly in the Cookie setting (including `x-goog-authuser` and `x-goog-pageid`), validate incomplete cookies in `loadLibrary`, and add a Trusted-Types-safe DevTools Console extraction script to the README.

## 0.2.0

### Minor Changes

- 0032b7d: Add YouTube Music Rex 0.0.7 music widget (`@rexnow/youtube-music`) supporting Home, Charts, New Releases, native Moods & Genres (`musicGenres`), Radio (`musicRadios`), Artists (`musicArtists`), Search, Album/Playlist details, direct VisionOS/iOS audio playback, and optional Cookie-authenticated My Library.
