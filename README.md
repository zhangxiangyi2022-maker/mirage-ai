<div align="center">
  <img src="public/icon.png" alt="MirageAI Icon" width="88" />
  <h1>MirageAI v2.0 (Electron)</h1>
  <p><strong>Universal Dynamic Wallpaper &amp; Glass Skin Compositor for Windows Desktop AI Apps</strong></p>
  <p><em>零 PowerShell 架构 · 基于 Electron 45 + React 19 + Tailwind CSS v4 + 14KB 原生 Win32 追踪引擎，给桌面 AI 客户端（Claude Desktop MSIX · OpenAI Codex MSIX · Antigravity · Cursor · Windsurf · Trae · VS Code · Terminal）贴上动态透明皮肤</em></p>
</div>

---

## 核心特性 (v2.0 Electron 彻底重构)

- **彻底告别 PowerShell**：全新 Electron 桌面端 + React 19 控制中心 + HTTP 206 Range 本地视频流服务，配合 14KB 原生 `mirage-win32-helper.exe` 完成 Win32 窗口透明度与 Z 轴舞台追踪。
- **8 款桌面端与商店版全适配**：自动识别微软商店 **MSIX 版 `Claude Desktop` / `OpenAI Codex`** 与常规桌面版 **`Antigravity IDE`、`Cursor`、`Windsurf`、`Trae`、`VS Code`、`Windows Terminal`**，支持手动定位 `.exe` 与 CDP 调试拉起内嵌注入。
- **自动联动 Steam Wallpaper Engine + 4 套星渊极光预设**：自动扫描本机 Steam 创意工坊（AppID `431960`）壁纸或导入本地 MP4 / WebM / GIF。
- **「领域展开」切肤动画 + `Alt + Q` 老板键**：切肤绽放径向光晕波纹；任意窗口按下 **`Alt+Q`** 或退出软件，1ms 还原所有桌面端至 100% 不透明原版。

---

## 快速运行与打包

```bash
npm install
npm test
npm start
npm run pack:dir   # 生成独立 release/win-unpacked/MirageAI.exe
```

## License

[MIT](./LICENSE)
