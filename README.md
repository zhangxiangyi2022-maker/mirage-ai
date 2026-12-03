<div align="center">
  <img src="public/icon.png" alt="MirageAI Icon" width="84" />
  <h1>MirageAI v2.0</h1>
  <p><strong>Restrained Under-DOM Background Engine for Desktop AI Clients (Solid Text &amp; Code Protection)</strong></p>
  <p>
    <em>纯 Electron + React 19 + 进程内 <code>koffi</code> Win32 与 CDP 底层注入打造：废除糊脸顶层纱幕与花哨特效，把壁纸严格压在网页 DOM 最底层（默认 <code>15%</code> 微透），正文、代码块、气泡与输入框保持 <code>95%+</code> 实底高对比度。</em>
  </p>
  <p>
    <a href="https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest"><img src="https://img.shields.io/github/v/release/zhangxiangyi2022-maker/mirage-ai?style=flat-square&color=D9613B" alt="Latest Release" /></a>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-181816?style=flat-square" alt="Platform" />
    <img src="https://img.shields.io/badge/Architecture-3--Tier%20Under--DOM-4A7C59?style=flat-square" alt="Under-DOM" />
    <img src="https://img.shields.io/badge/PowerShell-Zero%20Dependency-57554F?style=flat-square" alt="Zero PowerShell" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-8C8980?style=flat-square" alt="MIT License" /></a>
  </p>
</div>

<p align="center">
  <img src="assets/preview-studio.png" alt="MirageAI v2.0 Minimalist Studio" width="900" />
</p>

---

## Core Design Principles / 核心设计（克制 · 不糊字 · 零花哨）

1. **True 3-Tier Under-DOM Architecture（真三层底层显影 · 拒绝顶层糊脸）**
   - **Tier 0 (`z-index: 0`)**: 动态视频或静态壁纸严格置于网页 DOM 最底层，默认仅 **`15%` 显影度**（上限锁定 `38%`）+ **`2px` 轻微柔焦**，绝不盖在文字上方。
   - **Tier 1 (`z-index: 1`)**: 仅将最外层空白骨架容器设为透明，让壁纸只在留白区域自然透出。
   - **Tier 2 (`95%+ Solid Protection`)**: 自动识别宿主客户端当前处于深色或浅色模式，对所有 **`pre` 代码块、消息卡片、底部 `textarea` 输入框、弹窗与下拉菜单**强制施加 `95%` 哑光实底保护，代码与正文保持 100% 原生锐利度。

2. **Minimalist Warm Paper Studio（暖白纸感极简控制台 · 仅保留 2 个滑杆）**
   - 砍掉流光边框、领域展开冲击波、星空粒子与繁琐开关，只保留真正有用的两个旋钮：**`底层背景显影度 (5%–38%)`** 与 **`背景轻微柔焦 (0–16px)`**，左侧提供深/浅色宿主代码块实时对比度预览。

3. **One-Click Connection for Desktop AI Clients（桌面 AI 客户端一键连接背景）**
   - 原生支持 **`Claude Desktop`（含微软商店 MSIX）**、**`OpenAI Codex / ChatGPT Desktop`（含商店 WebView2 版）**、**`Antigravity IDE`**、**`Cursor`**、**`Windsurf`**、**`Trae`** 与 **`VS Code`**。
   - 自动扫描 **Steam Wallpaper Engine (`AppID 431960`)** 本地订阅壁纸，也支持直接拖入 `.mp4` / `.webm` / `.png` / `.jpg`。

4. **`Alt + Q` Instant Restore（`Alt+Q` 一秒无痕还原）**
   - 随时按下全局快捷键 **`Alt + Q`**（或点击顶栏「还原原版」/ 退出程序），立即移除注入样式，100% 恢复客户端出厂纯色外观，零文件修改。

---

## Download & Quick Start / 下载与快速使用

### Option A: Portable Windows Release (免安装便携版)
1. 从 [**GitHub Releases**](https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest) 下载 **`MirageAI-v2.0.0-win-x64.zip`**，解压后双击 `MirageAI.exe`。
2. 在「应用连接」栏点击目标软件右侧的 **「连接背景」** 即可自动挂接底层背景；随后点击任意壁纸或拖动滑杆都会实时同步，无需重复点击。
3. **Windows SmartScreen 首次启动说明**：
   > 开源便携版未捆绑商业 EV 签名证书，首次启动若弹出 *"Windows 已保护你的电脑"*，点击 **「更多信息」→「仍要运行」** 一次即可。

### Option B: Run from Source (源码运行)
```bash
npm install
npm test
npm start
```

---

## Companion Project / 姊妹项目

需要多 Agent 终端分屏调度、5h 额度状态栏与跨引擎上下文接力？欢迎查看 [**AgentDock v2.0**](https://github.com/zhangxiangyi2022-maker/agent-dock)。

## License

Released under the [MIT License](./LICENSE).
