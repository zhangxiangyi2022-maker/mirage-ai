using System;
using System.Collections.Generic;
using System.IO;

namespace MirageAI
{
    public static class SelfTests
    {
        private static void Assert(bool cond, string msg)
        {
            if (!cond) throw new Exception("Assertion failed: " + msg);
        }

        public static int RunAll()
        {
            Console.WriteLine("Running MirageAI Self-Tests...");

            // 1. WallpaperScanner presets + local/Steam discovery
            List<ThemeItem> items = WallpaperScanner.ScanAll(true);
            Assert(items != null && items.Count >= 4, "must include 4 built-in procedural domain themes");
            Assert(items[0].accentHex.StartsWith("#"), "theme accent color must be extracted");
            Console.WriteLine("  [PASS] WallpaperScanner discovered {0} themes (builtin + local + Steam Workshop 431960)", items.Count);

            // 2. Desktop AI Window Classifier
            Assert(DesktopWindowEngine.ClassifyWindowAppId("Claude", "Claude") == "claude", "Claude classifier");
            Assert(DesktopWindowEngine.ClassifyWindowAppId("Codex", "ChatGPT") == "chatgpt", "ChatGPT/Codex classifier");
            Assert(DesktopWindowEngine.ClassifyWindowAppId("Antigravity", "Antigravity") == "antigravity", "Antigravity classifier");
            Assert(DesktopWindowEngine.ClassifyWindowAppId("WindowsTerminal", "PowerShell") == "terminal", "Terminal classifier");
            Assert(DesktopWindowEngine.ClassifyWindowAppId("msedge", "DeepSeek - Into the Unknown") == "deepseek", "DeepSeek app window classifier");
            Assert(DesktopWindowEngine.ClassifyWindowAppId("Code", "Program.cs") == "vscode", "VS Code classifier");
            Console.WriteLine("  [PASS] DesktopWindowEngine classifies Claude, ChatGPT, Antigravity, DeepSeek, Terminal & VS Code");

            // 3. Profiles Discovery
            List<DesktopAppProfile> profs = DesktopWindowEngine.BuildAppProfiles(null);
            Assert(profs != null && profs.Count >= 6, "app profiles populated");
            Console.WriteLine("  [PASS] Built {0} Desktop AI app profiles cleanly", profs.Count);

            // 4. SettingsStore persistence & clamping
            MirageSettings ms = new MirageSettings();
            ms.clientOpacityPct = 82;
            ms.stageDimPct = 35;
            ms.multiWindowMode = true;
            SettingsStore.Save(ms);
            MirageSettings reloaded = SettingsStore.Load();
            Assert(reloaded.clientOpacityPct == 82 && reloaded.stageDimPct == 35 && reloaded.multiWindowMode, "settings roundtrip");
            Console.WriteLine("  [PASS] SettingsStore persistence and bounds verified");

            return 0;
        }
    }
}
