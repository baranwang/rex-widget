---
"@rexnow/youtube-music": patch
---

修复播放音频流解析在代理 IP 触发人机校验（LOGIN_REQUIRED）或单客户端返回 UNPLAYABLE 时失败的问题：在匿名 VISIONOS 失败后自动按序回退到带 Cookie 的 VISIONOS、刷新 visitorData 后的匿名/带 Cookie IOS，补充 HLS 清单（hlsManifestUrl）回退，并将 VISIONOS 音频直链请求头 UA 统一为 VISION_UA。
