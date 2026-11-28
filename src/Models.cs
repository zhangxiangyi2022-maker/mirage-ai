using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace MirageAI
{
    public class DesktopAppProfile
    {
        public string id { get; set; }
        public string name { get; set; }
        public string shortName { get; set; }
        public bool installed { get; set; }
        public bool running { get; set; }
        public int windowCount { get; set; }
        public string activeTitle { get; set; }
        [ScriptIgnore]
        public IntPtr primaryHwnd { get; set; }
        [ScriptIgnore]
        public string launchTarget { get; set; }
    }

    public class ThemeItem
    {
        public string id { get; set; }
        public string title { get; set; }
        public string source { get; set; }   // "builtin" | "steam" | "local"
        public string kind { get; set; }     // "procedural" | "video" | "image"
        public string accentHex { get; set; }
        public string secondaryHex { get; set; }
        [ScriptIgnore]
        public string mediaPath { get; set; }
        [ScriptIgnore]
        public string previewPath { get; set; }
    }

    public class MirageSettings
    {
        public bool overlayEnabled { get; set; }
        public bool multiWindowMode { get; set; }
        public string pinnedTargetAppId { get; set; }
        public string activeThemeId { get; set; }
        public int clientOpacityPct { get; set; }   // 65..96 (transparency of Desktop AI window)
        public int stageDimPct { get; set; }        // 0..85 (darkness veil over wallpaper for readability)
        public bool domainBurstEnabled { get; set; }
        public bool autoAccentBorder { get; set; }
        public bool videoMuted { get; set; }
        public bool bossKeyHidden { get; set; }
        public Dictionary<string, bool> enabledAppIds { get; set; }

        public MirageSettings()
        {
            overlayEnabled = true;
            multiWindowMode = true;
            pinnedTargetAppId = "";
            activeThemeId = "preset:void-cosmos";
            clientOpacityPct = 86;
            stageDimPct = 28;
            domainBurstEnabled = true;
            autoAccentBorder = true;
            videoMuted = true;
            bossKeyHidden = false;
            enabledAppIds = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
            enabledAppIds["claude"] = true;
            enabledAppIds["chatgpt"] = true;
            enabledAppIds["antigravity"] = true;
            enabledAppIds["gemini"] = true;
            enabledAppIds["deepseek"] = true;
            enabledAppIds["terminal"] = true;
            enabledAppIds["vscode"] = true;
        }
    }
}
