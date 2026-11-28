using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

namespace MirageAI
{
    public static class SettingsStore
    {
        private static string GetSettingsPath()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "MirageAI"
            );
            return Path.Combine(dir, "settings.json");
        }

        public static MirageSettings Load()
        {
            MirageSettings defaults = new MirageSettings();
            string path = GetSettingsPath();
            try
            {
                if (!File.Exists(path)) return defaults;
                string raw = File.ReadAllText(path, Encoding.UTF8);
                JavaScriptSerializer js = new JavaScriptSerializer();
                MirageSettings loaded = js.Deserialize<MirageSettings>(raw);
                if (loaded == null) return defaults;

                if (string.IsNullOrEmpty(loaded.activeThemeId)) loaded.activeThemeId = defaults.activeThemeId;
                if (loaded.clientOpacityPct < 60 || loaded.clientOpacityPct > 98) loaded.clientOpacityPct = defaults.clientOpacityPct;
                if (loaded.stageDimPct < 0 || loaded.stageDimPct > 85) loaded.stageDimPct = defaults.stageDimPct;
                if (loaded.pinnedTargetAppId == null) loaded.pinnedTargetAppId = "";
                if (loaded.enabledAppIds == null)
                {
                    loaded.enabledAppIds = defaults.enabledAppIds;
                }
                else
                {
                    foreach (string k in defaults.enabledAppIds.Keys)
                    {
                        if (!loaded.enabledAppIds.ContainsKey(k))
                        {
                            loaded.enabledAppIds[k] = defaults.enabledAppIds[k];
                        }
                    }
                }
                return loaded;
            }
            catch
            {
                return defaults;
            }
        }

        public static void Save(MirageSettings settings)
        {
            if (settings == null) return;
            try
            {
                string path = GetSettingsPath();
                string dir = Path.GetDirectoryName(path);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                JavaScriptSerializer js = new JavaScriptSerializer();
                File.WriteAllText(path, js.Serialize(settings), Encoding.UTF8);
            }
            catch { }
        }
    }
}
