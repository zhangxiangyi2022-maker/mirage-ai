using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Win32;

namespace MirageAI
{
    public static class WallpaperScanner
    {
        private static readonly object LockObj = new object();
        private static List<ThemeItem> CachedItems;
        private static DateTime CacheTime = DateTime.MinValue;

        public static string GetLocalWallpapersDir()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "MirageAI",
                "wallpapers"
            );
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            return dir;
        }

        public static bool IsVideoExt(string path)
        {
            if (string.IsNullOrEmpty(path)) return false;
            string ext = Path.GetExtension(path).ToLowerInvariant();
            return ext == ".mp4" || ext == ".webm" || ext == ".wmv" || ext == ".m4v";
        }

        public static bool IsImageExt(string path)
        {
            if (string.IsNullOrEmpty(path)) return false;
            string ext = Path.GetExtension(path).ToLowerInvariant();
            return ext == ".jpg" || ext == ".jpeg" || ext == ".png" || ext == ".gif" || ext == ".bmp" || ext == ".webp";
        }

        public static List<ThemeItem> GetBuiltInPresets()
        {
            List<ThemeItem> list = new List<ThemeItem>();
            list.Add(new ThemeItem
            {
                id = "preset:void-cosmos",
                title = "领域·苍蓝星渊",
                source = "builtin",
                kind = "procedural",
                accentHex = "#38BDF8",
                secondaryHex = "#818CF8",
                mediaPath = "",
                previewPath = ""
            });
            list.Add(new ThemeItem
            {
                id = "preset:crimson-shrine",
                title = "伏魔·暗夜绯红",
                source = "builtin",
                kind = "procedural",
                accentHex = "#FB7185",
                secondaryHex = "#F97316",
                mediaPath = "",
                previewPath = ""
            });
            list.Add(new ThemeItem
            {
                id = "preset:cyber-aurora",
                title = "霓虹·赛博极光",
                source = "builtin",
                kind = "procedural",
                accentHex = "#2DD4BF",
                secondaryHex = "#A855F7",
                mediaPath = "",
                previewPath = ""
            });
            list.Add(new ThemeItem
            {
                id = "preset:obsidian-zen",
                title = "曜石·极简夜幕",
                source = "builtin",
                kind = "procedural",
                accentHex = "#94A3B8",
                secondaryHex = "#475569",
                mediaPath = "",
                previewPath = ""
            });
            return list;
        }

        private static void ExtractDominantPalette(string imagePath, out string accentHex, out string secondaryHex)
        {
            accentHex = "#38BDF8";
            secondaryHex = "#A855F7";
            if (string.IsNullOrEmpty(imagePath) || !File.Exists(imagePath) || !IsImageExt(imagePath)) return;
            try
            {
                using (Bitmap raw = new Bitmap(imagePath))
                using (Bitmap small = new Bitmap(raw, new Size(24, 24)))
                {
                    long r1 = 0, g1 = 0, b1 = 0, w1 = 0;
                    int bestSatScore = -1;
                    Color peakColor = Color.FromArgb(56, 189, 248);

                    for (int y = 0; y < small.Height; y++)
                    {
                        for (int x = 0; x < small.Width; x++)
                        {
                            Color c = small.GetPixel(x, y);
                            int maxC = Math.Max(c.R, Math.Max(c.G, c.B));
                            int minC = Math.Min(c.R, Math.Min(c.G, c.B));
                            int sat = maxC - minC;
                            int luma = (c.R * 3 + c.G * 6 + c.B) / 10;
                            if (luma < 28 || luma > 238) continue;

                            int weight = 1 + sat / 16;
                            r1 += c.R * weight;
                            g1 += c.G * weight;
                            b1 += c.B * weight;
                            w1 += weight;

                            int score = sat * 2 + (luma > 80 && luma < 210 ? 40 : 0);
                            if (score > bestSatScore)
                            {
                                bestSatScore = score;
                                peakColor = c;
                            }
                        }
                    }

                    if (bestSatScore >= 25)
                    {
                        accentHex = string.Format("#{0:X2}{1:X2}{2:X2}",
                            Math.Min(255, peakColor.R + 28),
                            Math.Min(255, peakColor.G + 28),
                            Math.Min(255, peakColor.B + 28));
                    }
                    if (w1 > 0)
                    {
                        int ar = (int)Math.Min(255, (r1 / w1) + 18);
                        int ag = (int)Math.Min(255, (g1 / w1) + 18);
                        int ab = (int)Math.Min(255, (b1 / w1) + 18);
                        secondaryHex = string.Format("#{0:X2}{1:X2}{2:X2}", ar, ag, ab);
                    }
                }
            }
            catch { }
        }

        public static ThemeItem ImportLocalMedia(string sourceFilePath)
        {
            if (string.IsNullOrEmpty(sourceFilePath) || !File.Exists(sourceFilePath)) return null;
            if (!IsVideoExt(sourceFilePath) && !IsImageExt(sourceFilePath)) return null;

            string dstDir = GetLocalWallpapersDir();
            string safeBase = Regex.Replace(Path.GetFileNameWithoutExtension(sourceFilePath), @"[^\w\u4e00-\u9fa5\- ]", "_").Trim();
            if (string.IsNullOrEmpty(safeBase)) safeBase = "custom_skin";
            string ext = Path.GetExtension(sourceFilePath).ToLowerInvariant();
            string dstName = safeBase + "-" + (DateTime.UtcNow.Ticks % 100000L).ToString() + ext;
            string dstPath = Path.Combine(dstDir, dstName);

            File.Copy(sourceFilePath, dstPath, true);

            lock (LockObj)
            {
                CachedItems = null;
            }

            string acc;
            string sec;
            ExtractDominantPalette(dstPath, out acc, out sec);

            ThemeItem item = new ThemeItem();
            item.id = "local:" + dstName;
            item.title = safeBase;
            item.source = "local";
            item.kind = IsVideoExt(dstPath) ? "video" : "image";
            item.accentHex = acc;
            item.secondaryHex = sec;
            item.mediaPath = dstPath;
            item.previewPath = IsImageExt(dstPath) ? dstPath : "";
            return item;
        }

        public static ThemeItem FindById(string themeId)
        {
            List<ThemeItem> all = ScanAll(false);
            if (!string.IsNullOrEmpty(themeId))
            {
                for (int i = 0; i < all.Count; i++)
                {
                    if (string.Equals(all[i].id, themeId, StringComparison.OrdinalIgnoreCase))
                    {
                        return all[i];
                    }
                }
            }
            return all.Count > 0 ? all[0] : GetBuiltInPresets()[0];
        }

        public static List<ThemeItem> ScanAll(bool forceRefresh)
        {
            lock (LockObj)
            {
                if (!forceRefresh && CachedItems != null && (DateTime.UtcNow - CacheTime).TotalSeconds < 45)
                {
                    return CachedItems;
                }
            }

            List<ThemeItem> items = new List<ThemeItem>();
            List<ThemeItem> presets = GetBuiltInPresets();
            for (int i = 0; i < presets.Count; i++) items.Add(presets[i]);

            // 1. User's Local Imported Wallpapers (%LOCALAPPDATA%\MirageAI\wallpapers)
            try
            {
                string localDir = GetLocalWallpapersDir();
                string[] localFiles = Directory.GetFiles(localDir);
                Array.Sort(localFiles);
                for (int i = localFiles.Length - 1; i >= 0; i--)
                {
                    string f = localFiles[i];
                    bool isVid = IsVideoExt(f);
                    bool isImg = IsImageExt(f);
                    if (!isVid && !isImg) continue;

                    string acc;
                    string sec;
                    ExtractDominantPalette(isImg ? f : "", out acc, out sec);

                    ThemeItem ti = new ThemeItem();
                    ti.id = "local:" + Path.GetFileName(f);
                    ti.title = Path.GetFileNameWithoutExtension(f);
                    ti.source = "local";
                    ti.kind = isVid ? "video" : "image";
                    ti.accentHex = acc;
                    ti.secondaryHex = sec;
                    ti.mediaPath = f;
                    ti.previewPath = isImg ? f : "";
                    items.Add(ti);
                }
            }
            catch { }

            // 2. Steam Wallpaper Engine Workshop (AppID 431960)
            List<string> workshopRoots = FindWallpaperEngineWorkshopRoots();
            JavaScriptSerializer js = new JavaScriptSerializer();

            for (int r = 0; r < workshopRoots.Count; r++)
            {
                try
                {
                    string[] dirs = Directory.GetDirectories(workshopRoots[r]);
                    for (int i = 0; i < dirs.Length && items.Count < 100; i++)
                    {
                        string folder = dirs[i];
                        string pj = Path.Combine(folder, "project.json");
                        if (!File.Exists(pj)) continue;

                        try
                        {
                            string raw = File.ReadAllText(pj, Encoding.UTF8);
                            Dictionary<string, object> meta = js.Deserialize<Dictionary<string, object>>(raw);
                            if (meta == null) continue;

                            string title = meta.ContainsKey("title") && meta["title"] != null ? meta["title"].ToString().Trim() : Path.GetFileName(folder);
                            string fileRel = meta.ContainsKey("file") && meta["file"] != null ? meta["file"].ToString().Trim() : "";
                            string prevRel = meta.ContainsKey("preview") && meta["preview"] != null ? meta["preview"].ToString().Trim() : "";

                            string fullFile = !string.IsNullOrEmpty(fileRel) ? Path.Combine(folder, fileRel) : "";
                            string fullPrev = !string.IsNullOrEmpty(prevRel) ? Path.Combine(folder, prevRel) : "";
                            if (string.IsNullOrEmpty(fullPrev) || !File.Exists(fullPrev))
                            {
                                string pJpg = Path.Combine(folder, "preview.jpg");
                                string pGif = Path.Combine(folder, "preview.gif");
                                string pPng = Path.Combine(folder, "preview.png");
                                if (File.Exists(pJpg)) fullPrev = pJpg;
                                else if (File.Exists(pGif)) fullPrev = pGif;
                                else if (File.Exists(pPng)) fullPrev = pPng;
                            }

                            string acc;
                            string sec;
                            ExtractDominantPalette(fullPrev, out acc, out sec);

                            ThemeItem ti = new ThemeItem();
                            ti.id = "we:" + Path.GetFileName(folder);
                            ti.title = string.IsNullOrEmpty(title) ? ("Workshop " + Path.GetFileName(folder)) : title;
                            ti.source = "steam";
                            ti.accentHex = acc;
                            ti.secondaryHex = sec;
                            ti.previewPath = File.Exists(fullPrev) ? fullPrev : "";

                            if (!string.IsNullOrEmpty(fullFile) && File.Exists(fullFile) && IsVideoExt(fullFile))
                            {
                                ti.kind = "video";
                                ti.mediaPath = fullFile;
                                items.Add(ti);
                            }
                            else if (!string.IsNullOrEmpty(fullFile) && File.Exists(fullFile) && IsImageExt(fullFile))
                            {
                                ti.kind = "image";
                                ti.mediaPath = fullFile;
                                if (string.IsNullOrEmpty(ti.previewPath)) ti.previewPath = fullFile;
                                items.Add(ti);
                            }
                            else if (!string.IsNullOrEmpty(ti.previewPath))
                            {
                                ti.kind = "image";
                                ti.mediaPath = ti.previewPath;
                                items.Add(ti);
                            }
                        }
                        catch { }
                    }
                }
                catch { }
            }

            lock (LockObj)
            {
                CachedItems = items;
                CacheTime = DateTime.UtcNow;
            }
            return items;
        }

        public static List<string> FindWallpaperEngineWorkshopRoots()
        {
            HashSet<string> steamLibs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            string[] candidates = new string[]
            {
                @"C:\Program Files (x86)\Steam",
                @"C:\Program Files\Steam",
                @"D:\Steam",
                @"D:\SteamLibrary",
                @"E:\Steam",
                @"E:\SteamLibrary",
                @"F:\Steam",
                @"F:\SteamLibrary"
            };
            for (int i = 0; i < candidates.Length; i++)
            {
                if (Directory.Exists(candidates[i])) steamLibs.Add(Path.GetFullPath(candidates[i]));
            }

            try
            {
                using (RegistryKey rk = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam"))
                {
                    if (rk != null)
                    {
                        object sp = rk.GetValue("SteamPath");
                        if (sp != null)
                        {
                            string p = sp.ToString().Replace('/', '\\');
                            if (Directory.Exists(p)) steamLibs.Add(Path.GetFullPath(p));
                        }
                    }
                }
            }
            catch { }

            List<string> seedLibs = new List<string>(steamLibs);
            Regex vdfPathRx = new Regex("\"path\"\\s+\"([^\"]+)\"", RegexOptions.IgnoreCase);
            for (int i = 0; i < seedLibs.Count; i++)
            {
                string vdf = Path.Combine(seedLibs[i], "steamapps", "libraryfolders.vdf");
                if (!File.Exists(vdf)) continue;
                try
                {
                    string vdfText = File.ReadAllText(vdf, Encoding.UTF8);
                    MatchCollection mc = vdfPathRx.Matches(vdfText);
                    for (int m = 0; m < mc.Count; m++)
                    {
                        string libPath = mc[m].Groups[1].Value.Replace("\\\\", "\\");
                        if (Directory.Exists(libPath)) steamLibs.Add(Path.GetFullPath(libPath));
                    }
                }
                catch { }
            }

            List<string> roots = new List<string>();
            foreach (string lib in steamLibs)
            {
                string weContent = Path.Combine(lib, "steamapps", "workshop", "content", "431960");
                if (Directory.Exists(weContent)) roots.Add(weContent);
            }
            return roots;
        }
    }
}
