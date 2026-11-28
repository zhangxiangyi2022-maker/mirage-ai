using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace MirageAI
{
    public class TrayController : ApplicationContext
    {
        private readonly MirageSettings _settings;
        private readonly MirageStudioWindow _studio;
        private readonly NotifyIcon _trayIcon;
        private readonly Icon _appIcon;
        private readonly EventWaitHandle _wakeEvent;
        private volatile bool _exiting;

        public TrayController(EventWaitHandle wakeEvent)
        {
            _wakeEvent = wakeEvent;
            _settings = SettingsStore.Load();
            _appIcon = CreateOrLoadIcon();

            _studio = new MirageStudioWindow(_settings);
            AppDomain.CurrentDomain.ProcessExit += delegate
            {
                DesktopWindowEngine.RestoreAllModifiedWindows();
            };

            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("打开 MirageAI 换肤控制中心", null, delegate { ShowStudio(); });
            menu.Items.Add("⚡ 一键切换 老板键隐身 (Alt+Q)", null, delegate
            {
                _studio.Dispatcher.BeginInvoke((Action)delegate { _studio.ToggleBossKey(); });
            });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出（自动还原所有窗口皮肤）", null, delegate { ExitApp(); });

            _trayIcon = new NotifyIcon();
            _trayIcon.Icon = _appIcon;
            _trayIcon.Text = "MirageAI — 桌面端 AI 动态壁纸皮肤引擎 (Alt+Q 老板键)";
            _trayIcon.ContextMenuStrip = menu;
            _trayIcon.Visible = true;
            _trayIcon.DoubleClick += delegate { ShowStudio(); };

            ShowStudio();
            StartWakeListener();
        }

        private void ShowStudio()
        {
            _studio.Dispatcher.BeginInvoke((Action)delegate
            {
                if (!_studio.IsVisible) _studio.Show();
                if (_studio.WindowState == System.Windows.WindowState.Minimized)
                {
                    _studio.WindowState = System.Windows.WindowState.Normal;
                }
                _studio.Activate();
                _studio.RefreshAllUi();
            });
        }

        private void StartWakeListener()
        {
            if (_wakeEvent == null) return;
            Thread t = new Thread(new ThreadStart(delegate
            {
                while (!_exiting)
                {
                    if (_wakeEvent.WaitOne(500))
                    {
                        if (_exiting) break;
                        ShowStudio();
                    }
                }
            }));
            t.IsBackground = true;
            t.Start();
        }

        private static Icon CreateOrLoadIcon()
        {
            try
            {
                string pub = Environment.GetEnvironmentVariable("MIRAGEAI_PUBLIC_DIR");
                if (!string.IsNullOrEmpty(pub))
                {
                    string ico = Path.Combine(pub, "mirageai.ico");
                    if (File.Exists(ico)) return new Icon(ico, 32, 32);
                }
            }
            catch { }

            using (Bitmap bmp = new Bitmap(32, 32))
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                using (LinearGradientBrush b = new LinearGradientBrush(new Rectangle(0, 0, 32, 32), Color.FromArgb(56, 189, 248), Color.FromArgb(168, 85, 247), 45f))
                {
                    g.FillEllipse(b, 2, 2, 28, 28);
                }
                return Icon.FromHandle(bmp.GetHicon());
            }
        }

        private void ExitApp()
        {
            _exiting = true;
            try { _trayIcon.Visible = false; _trayIcon.Dispose(); } catch { }
            try { _studio.ShutdownCleanly(); } catch { DesktopWindowEngine.RestoreAllModifiedWindows(); }
            ExitThread();
        }
    }
}
