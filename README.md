<div align="center">
  <img src="public/icon.png" alt="MirageAI Icon" width="88" />
  <h1>MirageAI</h1>
  <p><strong>Universal Dynamic Wallpaper &amp; Glass Skin Compositor for Windows Desktop AI Apps</strong></p>
  <p><em>给真·桌面端 AI 客户端（Claude Desktop · ChatGPT · Antigravity IDE · Gemini · Terminal）实时贴上 Wallpaper Engine / 本地 MP4 动态透明皮肤</em></p>

  <p>
    <a href="https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest">
      <img src="https://img.shields.io/badge/Release-v0.1.0_Portable-f59e0b?style=for-the-badge" alt="Release v0.1.0" />
    </a>
    <a href="./build.ps1">
      <img src="https://img.shields.io/badge/Dependencies-Zero_(Native_.NET_%2B_WPF)-10b981?style=for-the-badge" alt="Zero Dependencies" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows_10%2F11-2563eb?style=for-the-badge" alt="Windows 10/11" />
    <img src="https://img.shields.io/badge/License-MIT-71717a?style=for-the-badge" alt="MIT License" />
  </p>
</div>

---

## 核心理念 (Why MirageAI?)

市面上的换肤插件大多只改网页 CSS——但真正高频写代码、对话的开发者每天都在用独立桌面客户端：**Claude Desktop**、**ChatGPT / Codex Desktop**、**Antigravity IDE**、**Gemini Desktop**、**Windows Terminal**。

**MirageAI** 不修改任何一行官方软件二进制文件或安装包：它通过 Win32 DWM 窗口轮廓追踪与硬件加速的后台透明合成层，在目标桌面 AI 客户端正下方实时同步播放你的 **Steam Wallpaper Engine 动态壁纸 / 本地 `.mp4` 视频 / 原生极光特效**，秒级实现 **真·桌面客户端透明皮肤 + 流光边框**。

---

## 效果预览

### 1. 桌面多 AI 客户端实时透明合成效果（支持双开同屏共享动态壁纸）
<p align="center">
  <img src="assets/preview-stage-effect.png" alt="MirageAI Desktop Overlay Stage Effect" width="100%" />
</p>

### 2. MirageAI 主题皮肤工坊与双滑块控制中心
<p align="center">
  <img src="assets/preview-studio.png" alt="MirageAI Studio Interface" width="100%" />
</p>

---

## 五大核心特性

- **零篡改适配真·桌面端 AI**：自动雷达识别本机 `Claude Desktop`、`ChatGPT / Codex 桌面端`、`Antigravity IDE`、`Gemini 桌面端`、`DeepSeek 桌面窗`、`Windows Terminal` 与 `VS Code / Cursor`，也支持用 **🎯 吸管锁定任意桌面窗口**。
- **自动联动 Steam Wallpaper Engine + 本地 MP4 一键导入**：自动扫描本机 Steam 创意工坊（AppID `431960`）已订阅壁纸，也支持一键导入本地 `.mp4` / `.webm` / `.gif` / `.png` / `.jpg` 文件——**开源仓库本身不内置任何版权动漫素材，100% 原创纯代码分发**。
- **「领域展开」切肤动画 + 壁纸自动取色极光框**：切换皮肤瞬间绽放径向光晕波纹，并自动从壁纸图片提取主色调为窗口边框与控件高亮染色。
- **双滑块保证看代码绝不糊眼**：右上直接实时拖动 **「桌面端透明度 (62%~96%)」** 与 **「壁纸护眼黑雾遮罩 (0%~82%)」**，兼顾背景视觉冲击与白字代码可读性。
- **「打工人老板键 (`Alt + Q`)」全系统一秒隐身**：任意窗口下按下 `Alt+Q` 或退出程序，所有被贴膜的桌面端 1ms 自动还原为 100% 不透明原版，绝不残留痕迹。

---

## 30 秒快速开始

1. 前往 [GitHub Releases](https://github.com/zhangxiangyi2022-maker/mirage-ai/releases/latest) 下载 `MirageAI-v0.1.0-win.zip` 并解压（或直接克隆本仓库 `git clone https://github.com/zhangxiangyi2022-maker/mirage-ai.git`）。
2. 双击 **`Install-Desktop-Shortcut.cmd`** 创建桌面快捷方式，或直接双击 **`MirageAI.vbs`** 无黑框启动。
3. 打开 **Claude Desktop / ChatGPT / Antigravity IDE**，在 MirageAI 选一款喜欢的动态壁纸或拖入本地 MP4，即刻生效！

---

## 自检与打包

无需 Visual Studio、Node.js 或 Python，PowerShell 一行构建：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
```

## License

[MIT](./LICENSE)
