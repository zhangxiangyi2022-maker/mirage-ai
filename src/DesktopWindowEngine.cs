using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

namespace MirageAI
{
    public class TrackedWindowInfo
    {
        public IntPtr Hwnd;
        public string AppId;
        public string ProcessName;
        public string Title;
        public int PixelLeft;
        public int PixelTop;
        public int PixelWidth;
        public int PixelHeight;
        public double DpiScale;
        public bool IsForeground;
    }

    public static class DesktopWindowEngine
    {
        public const int GWL_EXSTYLE = -20;
        public const int WS_EX_TRANSPARENT = 0x00000020;
        public const int WS_EX_TOOLWINDOW = 0x00000080;
        public const int WS_EX_LAYERED = 0x00080000;
        public const int WS_EX_NOACTIVATE = 0x08000000;

        public const int LWA_ALPHA = 0x00000002;

        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint SWP_NOOWNERZORDER = 0x0200;

        private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
        private const int DWMWA_CLOAKED = 14;

        public const int MOD_ALT = 0x0001;
        public const int MOD_NOREPEAT = 0x4000;
        public const uint VK_Q = 0x51;
        public const int WM_HOTKEY = 0x0312;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int lpdwProcessId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll", EntryPoint = "GetWindowLong")]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", EntryPoint = "SetWindowLong")]
        public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll")]
        public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

        public const uint GW_HWNDNEXT = 2;

        [DllImport("user32.dll")]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, int fsModifiers, uint vk);

        [DllImport("user32.dll")]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("user32.dll")]
        private static extern uint GetDpiForWindow(IntPtr hwnd);

        private static readonly object AppsLock = new object();
        private static Dictionary<string, string> LaunchTargetCache;
        private static DateTime LaunchTargetCacheTime = DateTime.MinValue;

        private static readonly Dictionary<IntPtr, int> OriginalExStyles = new Dictionary<IntPtr, int>();
        private static readonly Dictionary<IntPtr, byte> LastAppliedAlpha = new Dictionary<IntPtr, byte>();

        public static string QuoteArg(string s)
        {
            if (string.IsNullOrEmpty(s)) return "\"\"";
            return "\"" + s.Replace("\"", "\\\"") + "\"";
        }

        public static double GetWindowDpiScale(IntPtr hwnd)
        {
            try
            {
                uint dpi = GetDpiForWindow(hwnd);
                if (dpi >= 96 && dpi <= 480) return dpi / 96.0;
            }
            catch { }
            return 1.0;
        }

        public static bool TryGetCleanWindowRect(IntPtr hwnd, out RECT rect)
        {
            rect = new RECT();
            try
            {
                int hr = DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf(typeof(RECT)));
                if (hr == 0 && (rect.Right - rect.Left) > 0 && (rect.Bottom - rect.Top) > 0)
                {
                    return true;
                }
            }
            catch { }
            return GetWindowRect(hwnd, out rect);
        }

        private static bool IsWindowCloaked(IntPtr hwnd)
        {
            try
            {
                int cloaked;
                int hr = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, 4);
                return hr == 0 && cloaked != 0;
            }
            catch { return false; }
        }

        private static Dictionary<string, string> DiscoverInstalledLaunchTargets()
        {
            lock (AppsLock)
            {
                if (LaunchTargetCache != null && (DateTime.UtcNow - LaunchTargetCacheTime).TotalSeconds < 60)
                {
                    return LaunchTargetCache;
                }
            }

            Dictionary<string, string> map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);

            string agyExe = Path.Combine(local, "Programs", "Antigravity", "Antigravity.exe");
            if (File.Exists(agyExe)) map["antigravity"] = "exe:" + agyExe;

            string codeExe = Path.Combine(local, "Programs", "Microsoft VS Code", "Code.exe");
            if (!File.Exists(codeExe)) codeExe = Path.Combine(pf, "Microsoft VS Code", "Code.exe");
            if (File.Exists(codeExe)) map["vscode"] = "exe:" + codeExe;

            string wtExe = Path.Combine(local, "Microsoft", "WindowsApps", "wt.exe");
            if (File.Exists(wtExe)) map["terminal"] = "exe:" + wtExe;

            try
            {
                Type shellType = Type.GetTypeFromProgID("Shell.Application");
                if (shellType != null)
                {
                    object shell = Activator.CreateInstance(shellType);
                    object folder = shellType.InvokeMember("NameSpace", BindingFlags.InvokeMethod, null, shell, new object[] { "shell:AppsFolder" });
                    if (folder != null)
                    {
                        object items = folder.GetType().InvokeMember("Items", BindingFlags.InvokeMethod, null, folder, null);
                        if (items != null)
                        {
                            int count = Convert.ToInt32(items.GetType().InvokeMember("Count", BindingFlags.GetProperty, null, items, null));
                            for (int i = 0; i < count; i++)
                            {
                                object item = items.GetType().InvokeMember("Item", BindingFlags.InvokeMethod, null, items, new object[] { i });
                                if (item == null) continue;
                                Type it = item.GetType();
                                string name = Convert.ToString(it.InvokeMember("Name", BindingFlags.GetProperty, null, item, null) ?? "");
                                string appId = Convert.ToString(it.InvokeMember("Path", BindingFlags.GetProperty, null, item, null) ?? "");
                                if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(appId)) continue;

                                if (!map.ContainsKey("claude") && name.Equals("Claude", StringComparison.OrdinalIgnoreCase))
                                {
                                    map["claude"] = "appid:" + appId;
                                }
                                else if (!map.ContainsKey("chatgpt") && (appId.IndexOf("OpenAI.Codex", StringComparison.OrdinalIgnoreCase) >= 0 || name.Equals("ChatGPT", StringComparison.OrdinalIgnoreCase) || name.Equals("Codex", StringComparison.OrdinalIgnoreCase)))
                                {
                                    map["chatgpt"] = "appid:" + appId;
                                }
                                else if (!map.ContainsKey("antigravity") && name.IndexOf("Antigravity", StringComparison.OrdinalIgnoreCase) >= 0)
                                {
                                    map["antigravity"] = "appid:" + appId;
                                }
                                else if (!map.ContainsKey("gemini") && name.Equals("Gemini", StringComparison.OrdinalIgnoreCase))
                                {
                                    map["gemini"] = "appid:" + appId;
                                }
                                else if (!map.ContainsKey("deepseek") && name.IndexOf("DeepSeek", StringComparison.OrdinalIgnoreCase) >= 0)
                                {
                                    map["deepseek"] = "appid:" + appId;
                                }
                                else if (!map.ContainsKey("terminal") && (name.Equals("Terminal", StringComparison.OrdinalIgnoreCase) || name.IndexOf("Windows Terminal", StringComparison.OrdinalIgnoreCase) >= 0))
                                {
                                    map["terminal"] = "appid:" + appId;
                                }
                            }
                        }
                    }
                }
            }
            catch { }

            if (!map.ContainsKey("deepseek"))
            {
                map["deepseek"] = "webapp:https://chat.deepseek.com/";
            }

            lock (AppsLock)
            {
                LaunchTargetCache = map;
                LaunchTargetCacheTime = DateTime.UtcNow;
            }
            return map;
        }

        public static string ClassifyWindowAppId(string procName, string title)
        {
            string p = (procName ?? "").Trim();
            string t = (title ?? "").Trim();
            if (p.Equals("Claude", StringComparison.OrdinalIgnoreCase)) return "claude";
            if (p.Equals("ChatGPT", StringComparison.OrdinalIgnoreCase) || p.Equals("Codex", StringComparison.OrdinalIgnoreCase)
                || t.IndexOf("ChatGPT", StringComparison.OrdinalIgnoreCase) == 0) return "chatgpt";
            if (p.Equals("Antigravity", StringComparison.OrdinalIgnoreCase)
                || (p.Equals("Electron", StringComparison.OrdinalIgnoreCase) && t.IndexOf("Antigravity", StringComparison.OrdinalIgnoreCase) >= 0)) return "antigravity";
            if (p.Equals("Gemini", StringComparison.OrdinalIgnoreCase)
                || (p.Equals("msedgewebview2", StringComparison.OrdinalIgnoreCase) && t.Equals("Gemini", StringComparison.OrdinalIgnoreCase))) return "gemini";
            if (t.IndexOf("DeepSeek", StringComparison.OrdinalIgnoreCase) >= 0 && !p.Equals("explorer", StringComparison.OrdinalIgnoreCase)) return "deepseek";
            if (p.Equals("WindowsTerminal", StringComparison.OrdinalIgnoreCase) || p.Equals("wt", StringComparison.OrdinalIgnoreCase)) return "terminal";
            if (p.Equals("Code", StringComparison.OrdinalIgnoreCase) || p.Equals("Cursor", StringComparison.OrdinalIgnoreCase)) return "vscode";
            return "";
        }

        public static List<TrackedWindowInfo> EnumerateTargetWindows(HashSet<IntPtr> excludeHwnds, IntPtr customPinnedHwnd)
        {
            List<TrackedWindowInfo> result = new List<TrackedWindowInfo>();
            int selfPid = Process.GetCurrentProcess().Id;
            IntPtr fg = GetForegroundWindow();
            Dictionary<int, string> pidNames = new Dictionary<int, string>();

            EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (excludeHwnds != null && excludeHwnds.Contains(hWnd)) return true;
                if (!IsWindowVisible(hWnd) || IsIconic(hWnd) || IsWindowCloaked(hWnd)) return true;

                int pid;
                GetWindowThreadProcessId(hWnd, out pid);
                if (pid == 0 || pid == selfPid) return true;

                StringBuilder sb = new StringBuilder(256);
                GetWindowText(hWnd, sb, 256);
                string title = sb.ToString().Trim();
                if (string.IsNullOrEmpty(title)) return true;

                string procName;
                if (!pidNames.TryGetValue(pid, out procName))
                {
                    try
                    {
                        using (Process pr = Process.GetProcessById(pid))
                        {
                            procName = pr.ProcessName;
                        }
                    }
                    catch { procName = ""; }
                    pidNames[pid] = procName;
                }

                string appId = ClassifyWindowAppId(procName, title);
                if (hWnd == customPinnedHwnd && string.IsNullOrEmpty(appId))
                {
                    appId = "custom";
                }
                if (string.IsNullOrEmpty(appId)) return true;

                RECT r;
                if (!TryGetCleanWindowRect(hWnd, out r)) return true;
                int w = r.Right - r.Left;
                int h = r.Bottom - r.Top;
                if (w < 260 || h < 200) return true;

                result.Add(new TrackedWindowInfo
                {
                    Hwnd = hWnd,
                    AppId = appId,
                    ProcessName = procName,
                    Title = title,
                    PixelLeft = r.Left,
                    PixelTop = r.Top,
                    PixelWidth = w,
                    PixelHeight = h,
                    DpiScale = GetWindowDpiScale(hWnd),
                    IsForeground = (hWnd == fg)
                });
                return true;
            }, IntPtr.Zero);

            return result;
        }

        public static List<DesktopAppProfile> BuildAppProfiles(List<TrackedWindowInfo> liveWindows)
        {
            Dictionary<string, string> launchMap = DiscoverInstalledLaunchTargets();
            string[,] defs = new string[,]
            {
                { "claude", "Claude Desktop", "Claude" },
                { "chatgpt", "ChatGPT / Codex 桌面端", "ChatGPT" },
                { "antigravity", "Antigravity IDE", "AGY" },
                { "gemini", "Gemini 桌面端", "Gemini" },
                { "deepseek", "DeepSeek 独立桌面窗", "DeepSeek" },
                { "terminal", "Windows Terminal", "Terminal" },
                { "vscode", "VS Code / Cursor", "VSCode" }
            };

            List<DesktopAppProfile> list = new List<DesktopAppProfile>();
            for (int i = 0; i < defs.GetLength(0); i++)
            {
                string id = defs[i, 0];
                string tgt;
                launchMap.TryGetValue(id, out tgt);

                int winCnt = 0;
                IntPtr prim = IntPtr.Zero;
                string actTitle = "";
                if (liveWindows != null)
                {
                    for (int j = 0; j < liveWindows.Count; j++)
                    {
                        if (liveWindows[j].AppId == id)
                        {
                            winCnt++;
                            if (prim == IntPtr.Zero)
                            {
                                prim = liveWindows[j].Hwnd;
                                actTitle = liveWindows[j].Title;
                            }
                        }
                    }
                }

                list.Add(new DesktopAppProfile
                {
                    id = id,
                    name = defs[i, 1],
                    shortName = defs[i, 2],
                    installed = !string.IsNullOrEmpty(tgt) || winCnt > 0,
                    running = winCnt > 0,
                    windowCount = winCnt,
                    activeTitle = actTitle,
                    primaryHwnd = prim,
                    launchTarget = tgt ?? ""
                });
            }
            return list;
        }

        public static bool LaunchDesktopApp(DesktopAppProfile prof, out string message)
        {
            if (prof == null || string.IsNullOrEmpty(prof.launchTarget))
            {
                message = "未检测到该桌面客户端安装路径";
                return false;
            }
            try
            {
                if (prof.launchTarget.StartsWith("exe:"))
                {
                    ProcessStartInfo psi = new ProcessStartInfo(prof.launchTarget.Substring(4));
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                    message = "已启动 " + prof.name + "，MirageAI 将自动为其贴上动态皮肤";
                    return true;
                }
                if (prof.launchTarget.StartsWith("appid:"))
                {
                    ProcessStartInfo psi = new ProcessStartInfo("explorer.exe", "shell:AppsFolder\\" + prof.launchTarget.Substring(6));
                    psi.UseShellExecute = true;
                    Process.Start(psi);
                    message = "已启动 " + prof.name + "，等待窗口出现后将自动透明贴膜";
                    return true;
                }
                if (prof.launchTarget.StartsWith("webapp:"))
                {
                    string url = prof.launchTarget.Substring(7);
                    string browser = FindEdgeOrChrome();
                    if (!string.IsNullOrEmpty(browser))
                    {
                        string profDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MirageAI", "ds-window");
                        if (!Directory.Exists(profDir)) Directory.CreateDirectory(profDir);
                        ProcessStartInfo psi = new ProcessStartInfo(browser, "--user-data-dir=" + QuoteArg(profDir) + " --window-size=1120,760 --app=" + QuoteArg(url));
                        psi.UseShellExecute = false;
                        Process.Start(psi);
                    }
                    else
                    {
                        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                    }
                    message = "已打开 " + prof.name + "，MirageAI 即将为其套用动态壁纸";
                    return true;
                }
            }
            catch (Exception ex)
            {
                message = "启动失败: " + ex.Message;
                return false;
            }
            message = "未知启动方式";
            return false;
        }

        private static string FindEdgeOrChrome()
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string[] candidates = new string[]
            {
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe")
            };
            for (int i = 0; i < candidates.Length; i++)
            {
                if (File.Exists(candidates[i])) return candidates[i];
            }
            return null;
        }

        public static void ApplyWindowAlpha(IntPtr hwnd, int opacityPct)
        {
            if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
            byte alpha = (byte)Math.Max(140, Math.Min(250, (int)Math.Round(opacityPct * 2.55)));
            try
            {
                if (!OriginalExStyles.ContainsKey(hwnd))
                {
                    int orig = GetWindowLong(hwnd, GWL_EXSTYLE);
                    OriginalExStyles[hwnd] = orig;
                }
                int cur = GetWindowLong(hwnd, GWL_EXSTYLE);
                if ((cur & WS_EX_LAYERED) == 0)
                {
                    SetWindowLong(hwnd, GWL_EXSTYLE, cur | WS_EX_LAYERED);
                }
                byte prevAlpha;
                if (!LastAppliedAlpha.TryGetValue(hwnd, out prevAlpha) || prevAlpha != alpha)
                {
                    SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA);
                    LastAppliedAlpha[hwnd] = alpha;
                }
            }
            catch { }
        }

        public static void RestoreWindowAlpha(IntPtr hwnd)
        {
            try
            {
                int origStyle;
                if (OriginalExStyles.TryGetValue(hwnd, out origStyle))
                {
                    if (IsWindow(hwnd))
                    {
                        SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
                        SetWindowLong(hwnd, GWL_EXSTYLE, origStyle);
                    }
                    OriginalExStyles.Remove(hwnd);
                    LastAppliedAlpha.Remove(hwnd);
                }
            }
            catch { }
        }

        public static void RestoreAllModifiedWindows()
        {
            List<IntPtr> keys = new List<IntPtr>(OriginalExStyles.Keys);
            for (int i = 0; i < keys.Count; i++)
            {
                RestoreWindowAlpha(keys[i]);
            }
        }

        public static int ActiveModifiedWindowCount
        {
            get { return OriginalExStyles.Count; }
        }
    }
}
