<div align="center">
  <img src="public/icon.png" alt="MirageAI Icon" width="88" />
  <h1>MirageAI v2.0</h1>
  <p><strong>Zero-PowerShell Universal Dynamic Wallpaper &amp; Glass Skin Compositor for Windows Desktop AI Apps</strong></p>
  <p>
    <em>纯 Electron + React 19 + 进程内 <code>koffi</code> Win32 DWM 引擎打造：无需改包、零 PowerShell，同时给多款桌面 AI 客户端（Claude Desktop MSIX · OpenAI Codex MSIX · Antigravity · Cursor · Windsurf · Trae · VS Code · Windows Terminal）铺上硬件加速动态透明皮肤。</em>
  </p>
  <p>
    <a href="https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest"><img src="https://img.shields.io/github/v/release/zhangxiangyi2022-maker/mirage-ai?style=flat-square&color=0ea5e9" alt="Latest Release" /></a>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Platform" />
    <img src="https://img.shields.io/badge/Win32%20FFI-koffi%20In--Process-10b981?style=flat-square" alt="koffi Win32" />
    <img src="https://img.shields.io/badge/PowerShell-Zero%20Dependency-8b5cf6?style=flat-square" alt="Zero PowerShell" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square" alt="MIT License" /></a>
  </p>
</div>

<p align="center">
  <img src="assets/preview-studio.png" alt="MirageAI v2.0 Studio" width="900" />
</p>

---

## Key Features / 核心特性 (v2.0 全新重构)

1. **Zero PowerShell · In-Process Native Win32 DWM Compositor (零 PowerShell 进程内 Win32 追踪)**
   - Powered by **Electron 45 + React 19 + Tailwind CSS v4 + `koffi` (`user32.dll` / `dwmapi.dll`)** and a local `HTTP 206 Range` video streaming server — zero PowerShell scripts, zero external helper processes, `<4ms` window scan overhead.
   - **3-Window Parallel Stage Pool (`3窗并行舞台池`)**: Simultaneously tracks DWM extended frame bounds and Z-order behind up to **3 side-by-side AI windows** at once (e.g., Claude Desktop on the left + OpenAI Codex on the right).

2. **Dual-Engine Skinning for 8 Desktop AI Clients incl. Microsoft Store MSIX (8 端全适配 · 含商店版)**
   - Works out-of-the-box on **`Claude Desktop` (Standard + MSIX)**, **`OpenAI Codex / ChatGPT Desktop` (Standard + MSIX)**, **`Antigravity IDE`**, **`Cursor`**, **`Windsurf`**, **`Trae`**, **`VS Code`**, and **`Windows Terminal`**.
   - Combine **OS-level DWM Window Transparency (`SetLayeredWindowAttributes`)** with **1-Click CDP Inner Glass Injection** (`backdrop-filter` + translucent surfaces) without touching a single file on disk.

3. **Steam Wallpaper Engine Sync · Drag-and-Drop MP4 · Auto Dominant Accent Palette**
   - Automatically discovers subscribed **Steam Wallpaper Engine (`AppID 431960`)** dynamic wallpapers, parses `project.json` `schemecolor` or samples PNG preview pixels to tint glowing window borders (`autoAccentBorder`), and includes **4 built-in procedural aurora presets**.
   - **1-Second Drag & Drop**: Drop any `.mp4`, `.webm`, `.mov`, `.gif`, `.png`, or `.jpg` directly onto the MirageAI window to switch skins immediately with a **"Domain Expansion" (`领域展开`)** radial shockwave.

4. **`Alt + Q` Instant Boss Key & Crash-Safe Restoration (`Alt+Q` 一秒老板键还原)**
   - Press **`Alt + Q`** anywhere (or quit MirageAI) to restore every desktop AI window to 100% opaque stock appearance in `1ms`.

---

## Live Stage Preview / 透视舞台效果

<p align="center">
  <img src="assets/preview-stage-effect.png" alt="MirageAI Stage Effect" width="860" />
</p>

---

## Download & Quick Start / 下载与快速运行

### Option A: Portable Windows Release (免安装便携版)
1. Download **`MirageAI-v2.0.0-win-x64.zip`** from [**GitHub Releases**](https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest), unzip, and launch `MirageAI.exe`.
2. **Windows SmartScreen 首次启动说明 (First-Launch Note)**:
   > Because this open-source desktop build is not signed with a paid EV code-signing certificate yet, Windows SmartScreen may display *"Windows protected your PC / Windows 已保护你的电脑"* on first run. Click **`More info (更多信息)`** → **`Run anyway (仍要运行)`** once to open, or run from source below.

### Option B: Run or Pack from Source (源码运行与打包)
```bash
# 1. Install dependencies
npm install

# 2. Run automated unit tests (HTTP 206 Stream, MSIX/8-App CDP Discovery, koffi Multi-Stage Pool, Palette Extractor)
npm test

# 3. Build web UI & launch Electron app
npm start

# 4. Package standalone portable build -> release/win-unpacked/MirageAI.exe
npm run pack:dir
```

---

## Companion Project / 姊妹项目

Need a split-screen multi-agent terminal control plane, 5h quota Dynamic Island, and cross-agent MCP session handoff? Check out [**AgentDock v2.0**](https://github.com/zhangxiangyi2022-maker/agent-dock).

## License

Released under the [MIT License](./LICENSE).
