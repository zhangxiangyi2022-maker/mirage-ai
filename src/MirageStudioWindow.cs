using System;
using System.Collections.Generic;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace MirageAI
{
    public class MirageStudioWindow : Window
    {
        private static readonly FontFamily SansFont = new FontFamily("Segoe UI Variable Display, SF Pro Display, Segoe UI, PingFang SC, Microsoft YaHei UI");
        private static readonly FontFamily MonoFont = new FontFamily("Cascadia Mono, SF Mono, Consolas");

        private readonly MirageSettings _settings;
        private string _view = "themes"; // themes | targets
        private bool _pickModeActive;
        private bool _demoBuiltInOnly;
        private IntPtr _customPinnedHwnd = IntPtr.Zero;
        private int _pickCountdownTicks;

        private readonly Dictionary<IntPtr, StageBackdropWindow> _stages = new Dictionary<IntPtr, StageBackdropWindow>();
        private readonly Dictionary<string, ImageSource> _thumbCache = new Dictionary<string, ImageSource>(StringComparer.OrdinalIgnoreCase);

        private readonly Border _shellRoot;
        private readonly Border _glowHeaderAcc;
        private readonly StackPanel _navHost;
        private readonly StackPanel _liveTargetsSide;
        private readonly TextBlock _topStatusBadge;
        private readonly Border _bodyHost;
        private readonly TextBlock _toastText;
        private readonly TextBlock _bossKeyBtnTb;

        private readonly DispatcherTimer _syncTimer;
        private readonly DispatcherTimer _pickTimer;
        private List<DesktopAppProfile> _lastProfiles = new List<DesktopAppProfile>();
        private List<TrackedWindowInfo> _lastWindows = new List<TrackedWindowInfo>();
        private string _lastTargetSignature = "";
        private IntPtr _ownHwnd = IntPtr.Zero;
        private bool _hotkeyRegistered;
        private int _syncTickCounter;

        public event Action ExitRequested;

        public MirageStudioWindow(MirageSettings settings)
        {
            _settings = settings ?? SettingsStore.Load();
            Title = "MirageAI — 桌面端 AI 动态壁纸皮肤引擎";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Width = 1060;
            Height = 660;
            MinWidth = 880;
            MinHeight = 520;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            UseLayoutRounding = true;
            SnapsToDevicePixels = true;
            FontFamily = SansFont;

            ImageSource ico = LoadIconSource();
            if (ico != null) Icon = ico;

            Grid twoCol = new Grid();
            twoCol.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(222) });
            twoCol.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            // Left Sidebar
            Border sidebar = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(185, 11, 14, 22)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(40, 255, 255, 255)),
                BorderThickness = new Thickness(0, 0, 1, 0),
                Padding = new Thickness(12, 16, 12, 12)
            };
            DockPanel sbDock = new DockPanel { LastChildFill = false };

            DockPanel brandRow = new DockPanel { Margin = new Thickness(6, 0, 4, 16), Background = Brushes.Transparent };
            brandRow.MouseLeftButtonDown += OnDragMove;
            StackPanel brLeft = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            if (ico != null)
            {
                Image logo = new Image { Source = ico, Width = 24, Height = 24, Margin = new Thickness(0, 0, 8, 0) };
                RenderOptions.SetBitmapScalingMode(logo, BitmapScalingMode.HighQuality);
                brLeft.Children.Add(logo);
            }
            brLeft.Children.Add(new TextBlock
            {
                Text = "MirageAI",
                FontSize = 16,
                FontWeight = FontWeights.Bold,
                Foreground = Brushes.White
            });
            DockPanel.SetDock(brLeft, Dock.Left);
            Border verPill = new Border
            {
                CornerRadius = new CornerRadius(5),
                Padding = new Thickness(6, 2, 6, 2),
                Background = new SolidColorBrush(Color.FromArgb(30, 255, 255, 255)),
                Child = new TextBlock { Text = "v0.1", FontFamily = MonoFont, FontSize = 10, Foreground = new SolidColorBrush(Color.FromArgb(215, 226, 232, 240)) }
            };
            DockPanel.SetDock(verPill, Dock.Right);
            brandRow.Children.Add(verPill);
            brandRow.Children.Add(brLeft);
            DockPanel.SetDock(brandRow, Dock.Top);
            sbDock.Children.Add(brandRow);

            _navHost = new StackPanel();
            DockPanel.SetDock(_navHost, Dock.Top);
            sbDock.Children.Add(_navHost);

            sbDock.Children.Add(new TextBlock
            {
                Text = "桌面 AI 客户端雷达",
                FontSize = 10.5,
                FontWeight = FontWeights.SemiBold,
                Foreground = new SolidColorBrush(Color.FromArgb(165, 203, 213, 225)),
                Margin = new Thickness(8, 16, 4, 6)
            });
            DockPanel.SetDock(sbDock.Children[sbDock.Children.Count - 1], Dock.Top);

            _liveTargetsSide = new StackPanel();
            DockPanel.SetDock(_liveTargetsSide, Dock.Top);
            sbDock.Children.Add(_liveTargetsSide);

            Border sbFoot = new Border
            {
                BorderBrush = new SolidColorBrush(Color.FromArgb(28, 255, 255, 255)),
                BorderThickness = new Thickness(0, 1, 0, 0),
                Padding = new Thickness(8, 10, 4, 2)
            };
            StackPanel footSp = new StackPanel();
            footSp.Children.Add(new TextBlock
            {
                Text = "老板键 Alt+Q 一秒还原",
                FontSize = 11,
                FontWeight = FontWeights.SemiBold,
                Foreground = new SolidColorBrush(Color.FromRgb(186, 230, 253))
            });
            footSp.Children.Add(new TextBlock
            {
                Text = "零篡改原程序 · 退出自动还原",
                FontSize = 10.5,
                Foreground = new SolidColorBrush(Color.FromArgb(160, 203, 213, 225)),
                Margin = new Thickness(0, 2, 0, 0)
            });
            sbFoot.Child = footSp;
            DockPanel.SetDock(sbFoot, Dock.Bottom);
            sbDock.Children.Add(sbFoot);
            sidebar.Child = sbDock;
            Grid.SetColumn(sidebar, 0);
            twoCol.Children.Add(sidebar);

            // Right Main Panel
            DockPanel rightCol = new DockPanel { LastChildFill = true };

            Border topBar = new Border
            {
                Height = 54,
                Padding = new Thickness(20, 0, 14, 0),
                BorderBrush = new SolidColorBrush(Color.FromArgb(32, 255, 255, 255)),
                BorderThickness = new Thickness(0, 0, 0, 1),
                Background = Brushes.Transparent
            };
            topBar.MouseLeftButtonDown += OnDragMove;
            DockPanel topRow = new DockPanel();

            StackPanel topLeft = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            _glowHeaderAcc = new Border
            {
                Width = 8,
                Height = 8,
                CornerRadius = new CornerRadius(4),
                Margin = new Thickness(0, 0, 9, 0),
                Background = new SolidColorBrush(Color.FromRgb(56, 189, 248))
            };
            topLeft.Children.Add(_glowHeaderAcc);
            topLeft.Children.Add(new TextBlock
            {
                Text = "桌面 AI 动态皮肤中心",
                FontSize = 15,
                FontWeight = FontWeights.Bold,
                Foreground = Brushes.White,
                Margin = new Thickness(0, 0, 12, 0)
            });
            _topStatusBadge = new TextBlock
            {
                Text = "等待检测到桌面 AI 窗口...",
                FontSize = 11.5,
                Foreground = new SolidColorBrush(Color.FromArgb(200, 186, 230, 253)),
                VerticalAlignment = VerticalAlignment.Center
            };
            topLeft.Children.Add(_topStatusBadge);
            DockPanel.SetDock(topLeft, Dock.Left);

            StackPanel topRight = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center };
            _bossKeyBtnTb = new TextBlock
            {
                Text = _settings.bossKeyHidden ? "恢复皮肤 (Alt+Q)" : "老板键隐身 (Alt+Q)",
                FontSize = 11,
                FontWeight = FontWeights.SemiBold,
                Foreground = Brushes.White
            };
            Button bossBtn = MakeActionPill(_bossKeyBtnTb, new Thickness(10, 5, 10, 5), _settings.bossKeyHidden);
            bossBtn.Margin = new Thickness(0, 0, 6, 0);
            bossBtn.Click += delegate { ToggleBossKey(); };
            topRight.Children.Add(bossBtn);

            Button minBtn = MakeActionPill(new TextBlock { Text = "—", FontSize = 11, Foreground = Brushes.White }, new Thickness(9, 4, 9, 4), false);
            minBtn.Margin = new Thickness(0, 0, 4, 0);
            minBtn.Click += delegate { WindowState = WindowState.Minimized; };
            topRight.Children.Add(minBtn);

            Button hideBtn = MakeActionPill(new TextBlock { Text = "✕", FontSize = 11, Foreground = Brushes.White }, new Thickness(9, 4, 9, 4), false);
            hideBtn.ToolTip = "收起到系统托盘后台继续生效";
            hideBtn.Click += delegate { Hide(); };
            topRight.Children.Add(hideBtn);

            DockPanel.SetDock(topRight, Dock.Right);
            topRow.Children.Add(topRight);
            topRow.Children.Add(topLeft);
            topBar.Child = topRow;
            DockPanel.SetDock(topBar, Dock.Top);
            rightCol.Children.Add(topBar);

            _bodyHost = new Border { Background = Brushes.Transparent };
            rightCol.Children.Add(_bodyHost);
            Grid.SetColumn(rightCol, 1);
            twoCol.Children.Add(rightCol);

            Grid rootLayers = new Grid();
            rootLayers.Children.Add(twoCol);

            _toastText = new TextBlock { FontSize = 12, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White };
            Border toastWrap = new Border
            {
                CornerRadius = new CornerRadius(8),
                Padding = new Thickness(14, 8, 14, 8),
                Margin = new Thickness(0, 0, 20, 18),
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Bottom,
                Background = new SolidColorBrush(Color.FromArgb(232, 15, 23, 42)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(90, 255, 255, 255)),
                BorderThickness = new Thickness(1),
                Visibility = Visibility.Collapsed,
                IsHitTestVisible = false,
                Child = _toastText
            };
            rootLayers.Children.Add(toastWrap);

            _shellRoot = new Border
            {
                CornerRadius = new CornerRadius(12),
                BorderThickness = new Thickness(1.2),
                Background = new SolidColorBrush(Color.FromArgb(236, 13, 17, 26)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(140, 56, 189, 248)),
                ClipToBounds = true,
                Child = rootLayers
            };
            Content = _shellRoot;

            SourceInitialized += delegate
            {
                _ownHwnd = new WindowInteropHelper(this).Handle;
                if (_ownHwnd != IntPtr.Zero)
                {
                    HwndSource src = HwndSource.FromHwnd(_ownHwnd);
                    if (src != null) src.AddHook(WndProcHook);
                    _hotkeyRegistered = DesktopWindowEngine.RegisterHotKey(
                        _ownHwnd,
                        9527,
                        DesktopWindowEngine.MOD_ALT | DesktopWindowEngine.MOD_NOREPEAT,
                        DesktopWindowEngine.VK_Q
                    );
                }
            };

            Closing += delegate(object s, System.ComponentModel.CancelEventArgs e)
            {
                e.Cancel = true;
                Hide();
            };

            _syncTimer = new DispatcherTimer();
            _syncTimer.Interval = TimeSpan.FromMilliseconds(35);
            _syncTimer.Tick += delegate { OnSyncTick(); };
            _syncTimer.Start();

            _pickTimer = new DispatcherTimer();
            _pickTimer.Interval = TimeSpan.FromMilliseconds(150);
            _pickTimer.Tick += OnPickWindowTick;

            RefreshAllUi();
            OnSyncTick();
        }

        private IntPtr WndProcHook(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (msg == DesktopWindowEngine.WM_HOTKEY && wParam.ToInt32() == 9527)
            {
                ToggleBossKey();
                handled = true;
            }
            return IntPtr.Zero;
        }

        public void ToggleBossKey()
        {
            _settings.bossKeyHidden = !_settings.bossKeyHidden;
            SettingsStore.Save(_settings);
            if (_settings.bossKeyHidden)
            {
                HideAllStagesAndRestoreTargets();
                ShowToast("老板键生效：桌面客户端已秒变 100% 正经原版");
            }
            else
            {
                ShowToast("已解除老板键：动态壁纸皮肤瞬间恢复");
            }
            _bossKeyBtnTb.Text = _settings.bossKeyHidden ? "恢复皮肤 (Alt+Q)" : "老板键隐身 (Alt+Q)";
            OnSyncTick();
            RefreshAllUi();
        }

        private void HideAllStagesAndRestoreTargets()
        {
            foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
            {
                kv.Value.PauseAndHide();
            }
            DesktopWindowEngine.RestoreAllModifiedWindows();
        }

        public void ShutdownCleanly()
        {
            _syncTimer.Stop();
            _pickTimer.Stop();
            if (_hotkeyRegistered && _ownHwnd != IntPtr.Zero)
            {
                DesktopWindowEngine.UnregisterHotKey(_ownHwnd, 9527);
            }
            HideAllStagesAndRestoreTargets();
            foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
            {
                try { kv.Value.Close(); } catch { }
            }
            _stages.Clear();
            if (ExitRequested != null) ExitRequested();
        }

        private void OnSyncTick()
        {
            _syncTickCounter++;
            HashSet<IntPtr> ownHwnds = new HashSet<IntPtr>();
            if (_ownHwnd != IntPtr.Zero) ownHwnds.Add(_ownHwnd);
            foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
            {
                if (kv.Value.HwndHandle != IntPtr.Zero) ownHwnds.Add(kv.Value.HwndHandle);
            }

            List<TrackedWindowInfo> live = DesktopWindowEngine.EnumerateTargetWindows(ownHwnds, _customPinnedHwnd);
            _lastWindows = live;

            if (_syncTickCounter % 18 == 1)
            {
                _lastProfiles = DesktopWindowEngine.BuildAppProfiles(live);
                string sig = "";
                for (int i = 0; i < live.Count; i++)
                {
                    sig += live[i].Hwnd.ToInt64().ToString() + ":" + live[i].AppId + ";";
                }
                if (sig != _lastTargetSignature)
                {
                    _lastTargetSignature = sig;
                    UpdateSidebarAndStatusOnly();
                    if (_view == "targets" && IsVisible) RebuildBodyOnly();
                }
            }

            if (!_settings.overlayEnabled || _settings.bossKeyHidden)
            {
                HideAllStagesAndRestoreTargets();
                return;
            }

            // Determine which target windows get overlaid (single foreground/recent vs multi-window concurrent!)
            List<TrackedWindowInfo> enabledTargets = new List<TrackedWindowInfo>();
            for (int i = 0; i < live.Count; i++)
            {
                TrackedWindowInfo win = live[i];
                bool isCustom = (win.Hwnd == _customPinnedHwnd);
                bool enabled = isCustom || !_settings.enabledAppIds.ContainsKey(win.AppId) || _settings.enabledAppIds[win.AppId];
                if (!enabled) continue;
                if (!string.IsNullOrEmpty(_settings.pinnedTargetAppId) && win.AppId != _settings.pinnedTargetAppId && !isCustom) continue;
                enabledTargets.Add(win);
            }

            List<TrackedWindowInfo> activeTargets = new List<TrackedWindowInfo>();
            if (enabledTargets.Count > 0)
            {
                if (_settings.multiWindowMode)
                {
                    for (int i = 0; i < enabledTargets.Count && i < 4; i++)
                    {
                        activeTargets.Add(enabledTargets[i]);
                    }
                }
                else
                {
                    TrackedWindowInfo chosen = enabledTargets[0];
                    for (int i = 0; i < enabledTargets.Count; i++)
                    {
                        if (enabledTargets[i].IsForeground)
                        {
                            chosen = enabledTargets[i];
                            break;
                        }
                    }
                    activeTargets.Add(chosen);
                }
            }

            HashSet<IntPtr> activeSet = new HashSet<IntPtr>();
            ThemeItem curTheme = WallpaperScanner.FindById(_settings.activeThemeId);

            for (int i = 0; i < activeTargets.Count; i++)
            {
                TrackedWindowInfo tw = activeTargets[i];
                activeSet.Add(tw.Hwnd);

                StageBackdropWindow stage;
                if (!_stages.TryGetValue(tw.Hwnd, out stage))
                {
                    stage = new StageBackdropWindow();
                    _stages[tw.Hwnd] = stage;
                }
                stage.SyncThemeAndStyle(curTheme, _settings, true);
                DesktopWindowEngine.ApplyWindowAlpha(tw.Hwnd, _settings.clientOpacityPct);
                stage.AlignBehindTargetWindow(tw);
            }

            // Clean up or restore windows that minimized/closed/unpinned
            List<IntPtr> stageKeys = new List<IntPtr>(_stages.Keys);
            for (int i = 0; i < stageKeys.Count; i++)
            {
                IntPtr k = stageKeys[i];
                if (!activeSet.Contains(k))
                {
                    _stages[k].PauseAndHide();
                    DesktopWindowEngine.RestoreWindowAlpha(k);
                    if (!DesktopWindowEngine.IsWindow(k))
                    {
                        try { _stages[k].Close(); } catch { }
                        _stages.Remove(k);
                    }
                }
            }
        }

        private void OnPickWindowTick(object sender, EventArgs e)
        {
            _pickCountdownTicks--;
            IntPtr fg = DesktopWindowEngine.GetForegroundWindow();
            if (fg != IntPtr.Zero && fg != _ownHwnd)
            {
                _customPinnedHwnd = fg;
                _pickModeActive = false;
                _pickTimer.Stop();
                OnSyncTick();
                RefreshAllUi();
                ShowToast("已锁定外部窗口并立刻贴上动态壁纸皮肤！");
                return;
            }
            if (_pickCountdownTicks <= 0)
            {
                _pickModeActive = false;
                _pickTimer.Stop();
                RefreshAllUi();
                ShowToast("吸管抓取已超时，可重试并点击你想套肤的目标软件窗口");
            }
        }

        private void StartWindowPicker()
        {
            _pickModeActive = true;
            _pickCountdownTicks = 55; // ~8 seconds
            _pickTimer.Start();
            RefreshAllUi();
            ShowToast("请在 8 秒内点一下你想套肤的桌面软件窗口（如 Claude / Cursor / QQ）...");
        }

        private void OnDragMove(object sender, MouseButtonEventArgs e)
        {
            if (e.ClickCount == 2)
            {
                WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
                return;
            }
            try { DragMove(); }
            catch { }
        }

        private void ShowToast(string msg)
        {
            Border wrap = _toastText.Parent as Border;
            if (wrap == null) return;
            _toastText.Text = msg;
            wrap.Visibility = Visibility.Visible;
            DispatcherTimer dt = new DispatcherTimer();
            dt.Interval = TimeSpan.FromMilliseconds(2600);
            dt.Tick += delegate
            {
                dt.Stop();
                wrap.Visibility = Visibility.Collapsed;
            };
            dt.Start();
        }

        private void ApplyThemeChange(ThemeItem theme, bool burst)
        {
            if (theme == null) return;
            _settings.activeThemeId = theme.id;
            SettingsStore.Save(_settings);

            foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
            {
                kv.Value.SyncThemeAndStyle(theme, _settings, burst);
            }
            UpdateAccentChrome();
            RefreshAllUi();
        }

        private void UpdateAccentChrome()
        {
            ThemeItem cur = WallpaperScanner.FindById(_settings.activeThemeId);
            Color acc = _settings.autoAccentBorder
                ? StageBackdropWindow.ParseHex(cur.accentHex, Color.FromRgb(56, 189, 248))
                : Color.FromRgb(56, 189, 248);

            _glowHeaderAcc.Background = new SolidColorBrush(acc);
            _shellRoot.BorderBrush = new SolidColorBrush(Color.FromArgb(145, acc.R, acc.G, acc.B));
        }

        private void UpdateSidebarAndStatusOnly()
        {
            UpdateAccentChrome();
            int runWins = _lastWindows.Count;
            if (_settings.bossKeyHidden)
            {
                _topStatusBadge.Text = "老板键隐身中 · Alt+Q 恢复";
            }
            else if (!_settings.overlayEnabled)
            {
                _topStatusBadge.Text = "皮肤引擎已暂停";
            }
            else if (runWins > 0)
            {
                _topStatusBadge.Text = string.Format("实时透视生效中 · 正在为 {0} 个桌面窗口渲染皮肤",
                    _settings.multiWindowMode ? Math.Min(4, runWins) : 1);
            }
            else
            {
                _topStatusBadge.Text = "待命中 · 打开 Claude / ChatGPT / Antigravity 后自动套肤";
            }

            _liveTargetsSide.Children.Clear();
            List<DesktopAppProfile> profiles = _lastProfiles;
            for (int i = 0; i < profiles.Count; i++)
            {
                DesktopAppProfile prof = profiles[i];
                bool enabled = !_settings.enabledAppIds.ContainsKey(prof.id) || _settings.enabledAppIds[prof.id];
                DockPanel row = new DockPanel { Margin = new Thickness(6, 4, 6, 4) };
                TextBlock badge = new TextBlock
                {
                    Text = prof.running ? (enabled ? "贴膜中" : "已停用") : (prof.installed ? "未打开" : "未安装"),
                    FontSize = 10,
                    Foreground = new SolidColorBrush(prof.running && enabled
                        ? Color.FromRgb(52, 211, 153)
                        : Color.FromArgb(150, 203, 213, 225)),
                    VerticalAlignment = VerticalAlignment.Center
                };
                DockPanel.SetDock(badge, Dock.Right);
                row.Children.Add(badge);

                StackPanel left = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
                left.Children.Add(new Ellipse
                {
                    Width = 6,
                    Height = 6,
                    Margin = new Thickness(0, 0, 6, 0),
                    Fill = new SolidColorBrush(prof.running
                        ? Color.FromRgb(52, 211, 153)
                        : (prof.installed ? Color.FromArgb(140, 203, 213, 225) : Color.FromArgb(65, 148, 163, 184)))
                });
                left.Children.Add(new TextBlock { Text = prof.shortName, FontSize = 11.5, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White });
                row.Children.Add(left);
                _liveTargetsSide.Children.Add(row);
            }
        }

        public void RefreshAllUi()
        {
            _bossKeyBtnTb.Text = _settings.bossKeyHidden ? "恢复皮肤 (Alt+Q)" : "老板键隐身 (Alt+Q)";
            _navHost.Children.Clear();
            List<ThemeItem> themes = _demoBuiltInOnly ? WallpaperScanner.GetBuiltInPresets() : WallpaperScanner.ScanAll(false);
            AddNavBtn("主题皮肤工坊", "themes", themes.Count.ToString());
            AddNavBtn("桌面 AI 目标管理", "targets", _lastWindows.Count > 0 ? string.Format("{0} 活跃", _lastWindows.Count) : "启动/选窗");
            UpdateSidebarAndStatusOnly();
            RebuildBodyOnly();
        }

        private void RebuildBodyOnly()
        {
            if (_view == "targets") _bodyHost.Child = BuildTargetsView();
            else _bodyHost.Child = BuildThemesView();
        }

        private void AddNavBtn(string label, string key, string badge)
        {
            bool act = _view == key;
            DockPanel row = new DockPanel();
            if (!string.IsNullOrEmpty(badge))
            {
                TextBlock bt = new TextBlock
                {
                    Text = badge,
                    FontSize = 10.5,
                    FontFamily = MonoFont,
                    Foreground = new SolidColorBrush(Color.FromArgb(190, 203, 213, 225)),
                    VerticalAlignment = VerticalAlignment.Center
                };
                DockPanel.SetDock(bt, Dock.Right);
                row.Children.Add(bt);
            }
            row.Children.Add(new TextBlock
            {
                Text = label,
                FontSize = 13,
                FontWeight = act ? FontWeights.Bold : FontWeights.Medium,
                Foreground = Brushes.White
            });

            Button b = MakeActionPill(row, new Thickness(10, 8, 10, 8), act);
            b.HorizontalAlignment = HorizontalAlignment.Stretch;
            b.HorizontalContentAlignment = HorizontalAlignment.Stretch;
            b.Margin = new Thickness(0, 0, 0, 4);
            b.Click += delegate { _view = key; RefreshAllUi(); };
            _navHost.Children.Add(b);
        }

        private UIElement BuildThemesView()
        {
            List<ThemeItem> themes = _demoBuiltInOnly ? WallpaperScanner.GetBuiltInPresets() : WallpaperScanner.ScanAll(false);
            ThemeItem cur = WallpaperScanner.FindById(_settings.activeThemeId);
            Color curAcc = StageBackdropWindow.ParseHex(cur.accentHex, Color.FromRgb(56, 189, 248));

            ScrollViewer sv = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(20, 16, 20, 22) };
            StackPanel root = new StackPanel();

            // 1. Control & Live Tuning Strip (with 1-Click Local Import + Domain Expansion Burst!)
            Border ctrlCard = new Border
            {
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(16, 14, 16, 14),
                Margin = new Thickness(0, 0, 0, 14),
                Background = new SolidColorBrush(Color.FromArgb(26, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(75, curAcc.R, curAcc.G, curAcc.B)),
                BorderThickness = new Thickness(1)
            };
            StackPanel cardSp = new StackPanel();

            DockPanel topLine = new DockPanel { Margin = new Thickness(0, 0, 0, 12) };
            StackPanel ctaBtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };

            Button burstBtn = MakeActionPill(new TextBlock { Text = "⚡ 领域展开特效", FontSize = 11.5, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White }, new Thickness(10, 6, 10, 6), false);
            burstBtn.Margin = new Thickness(0, 0, 6, 0);
            burstBtn.Click += delegate
            {
                Color a = StageBackdropWindow.ParseHex(cur.accentHex, Color.FromRgb(56, 189, 248));
                Color s = StageBackdropWindow.ParseHex(cur.secondaryHex, Color.FromRgb(129, 140, 248));
                foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
                {
                    kv.Value.TriggerDomainExpansionBurst(a, s);
                }
                ShowToast(_stages.Count > 0 ? "已对活跃桌面 AI 窗口触发领域展开光效！" : "请先打开任意桌面 AI 客户端（或点右侧吸管选窗）");
            };
            ctaBtns.Children.Add(burstBtn);

            Button rescanBtn = MakeActionPill(new TextBlock { Text = "重扫工坊", FontSize = 11.5, Foreground = Brushes.White }, new Thickness(10, 6, 10, 6), false);
            rescanBtn.Margin = new Thickness(0, 0, 6, 0);
            rescanBtn.Click += delegate
            {
                List<ThemeItem> fresh = WallpaperScanner.ScanAll(true);
                RefreshAllUi();
                ShowToast(string.Format("扫描完毕：发现 {0} 款可用动态/静态壁纸皮肤", fresh.Count));
            };
            ctaBtns.Children.Add(rescanBtn);

            Button importBtn = MakeActionPill(new TextBlock { Text = "+ 本地一键添加 (MP4 / 图片)", FontSize = 11.5, FontWeight = FontWeights.Bold, Foreground = Brushes.White }, new Thickness(12, 6, 12, 6), true, curAcc);
            importBtn.Click += delegate
            {
                Microsoft.Win32.OpenFileDialog dlg = new Microsoft.Win32.OpenFileDialog();
                dlg.Title = "选择你的动漫打斗 MP4 / Wallpaper 视频 / 高清图片作为 AI 皮肤";
                dlg.Filter = "视频与高清图片 (*.mp4;*.webm;*.gif;*.png;*.jpg;*.jpeg)|*.mp4;*.webm;*.gif;*.png;*.jpg;*.jpeg|所有文件 (*.*)|*.*";
                bool? ok = dlg.ShowDialog(this);
                if (ok == true && !string.IsNullOrEmpty(dlg.FileName))
                {
                    ThemeItem imported = WallpaperScanner.ImportLocalMedia(dlg.FileName);
                    if (imported != null)
                    {
                        WallpaperScanner.ScanAll(true);
                        ApplyThemeChange(imported, true);
                        ShowToast("已导入并立刻套上新皮肤: " + imported.title);
                    }
                    else
                    {
                        ShowToast("导入失败：请选择支持的视频或图片格式");
                    }
                }
            };
            ctaBtns.Children.Add(importBtn);
            DockPanel.SetDock(ctaBtns, Dock.Right);
            topLine.Children.Add(ctaBtns);

            StackPanel titleLeft = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 12, 0) };
            titleLeft.Children.Add(new TextBlock
            {
                Text = "当前皮肤：" + cur.title,
                FontSize = 14,
                FontWeight = FontWeights.Bold,
                Foreground = Brushes.White,
                TextTrimming = TextTrimming.CharacterEllipsis
            });
            titleLeft.Children.Add(new TextBlock
            {
                Text = "自动扫描 Steam Wallpaper Engine (431960) · 多窗口同屏透视",
                FontSize = 11,
                Foreground = new SolidColorBrush(Color.FromArgb(185, 203, 213, 225)),
                TextTrimming = TextTrimming.CharacterEllipsis,
                Margin = new Thickness(0, 2, 0, 0)
            });
            topLine.Children.Add(titleLeft);
            cardSp.Children.Add(topLine);

            // Real-time Dual Sliders (Readability Guarantee!)
            Grid sliders = new Grid();
            sliders.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            sliders.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(20) });
            sliders.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            StackPanel sLeft = new StackPanel();
            TextBlock sLeftLbl = new TextBlock
            {
                Text = string.Format("桌面端透明度（客户端实底 {0}% — 越低背景动漫越清楚）", _settings.clientOpacityPct),
                FontSize = 11.5,
                Foreground = new SolidColorBrush(Color.FromArgb(225, 241, 245, 249)),
                Margin = new Thickness(0, 0, 0, 5)
            };
            Slider opSlider = new Slider { Minimum = 62, Maximum = 96, Value = _settings.clientOpacityPct, TickFrequency = 1, IsSnapToTickEnabled = true };
            opSlider.ValueChanged += delegate
            {
                int val = (int)Math.Round(opSlider.Value);
                _settings.clientOpacityPct = val;
                sLeftLbl.Text = string.Format("桌面端透明度（客户端实底 {0}% — 越低背景动漫越清楚）", val);
                SettingsStore.Save(_settings);
                OnSyncTick();
            };
            sLeft.Children.Add(sLeftLbl);
            sLeft.Children.Add(opSlider);
            Grid.SetColumn(sLeft, 0);
            sliders.Children.Add(sLeft);

            StackPanel sRight = new StackPanel();
            TextBlock sRightLbl = new TextBlock
            {
                Text = string.Format("壁纸护眼黑雾遮罩 ({0}% — 调高看代码更清晰)", _settings.stageDimPct),
                FontSize = 11.5,
                Foreground = new SolidColorBrush(Color.FromArgb(225, 241, 245, 249)),
                Margin = new Thickness(0, 0, 0, 5)
            };
            Slider dimSlider = new Slider { Minimum = 0, Maximum = 82, Value = _settings.stageDimPct, TickFrequency = 1, IsSnapToTickEnabled = true };
            dimSlider.ValueChanged += delegate
            {
                int val = (int)Math.Round(dimSlider.Value);
                _settings.stageDimPct = val;
                sRightLbl.Text = string.Format("壁纸护眼黑雾遮罩 ({0}% — 调高看代码更清晰)", val);
                SettingsStore.Save(_settings);
                ThemeItem th = WallpaperScanner.FindById(_settings.activeThemeId);
                foreach (KeyValuePair<IntPtr, StageBackdropWindow> kv in _stages)
                {
                    kv.Value.SyncThemeAndStyle(th, _settings, false);
                }
            };
            sRight.Children.Add(sRightLbl);
            sRight.Children.Add(dimSlider);
            Grid.SetColumn(sRight, 2);
            sliders.Children.Add(sRight);
            cardSp.Children.Add(sliders);

            // Quick Mode Pills row
            WrapPanel optsRow = new WrapPanel { Margin = new Thickness(0, 10, 0, 0) };
            optsRow.Children.Add(MakeToggleChip("多 AI 双开同框透明", _settings.multiWindowMode, delegate
            {
                _settings.multiWindowMode = !_settings.multiWindowMode;
                SettingsStore.Save(_settings);
                OnSyncTick();
                RefreshAllUi();
            }));
            optsRow.Children.Add(MakeToggleChip("切皮肤「领域展开」特效", _settings.domainBurstEnabled, delegate
            {
                _settings.domainBurstEnabled = !_settings.domainBurstEnabled;
                SettingsStore.Save(_settings);
                RefreshAllUi();
            }));
            optsRow.Children.Add(MakeToggleChip("壁纸自动取色极光框", _settings.autoAccentBorder, delegate
            {
                _settings.autoAccentBorder = !_settings.autoAccentBorder;
                SettingsStore.Save(_settings);
                ApplyThemeChange(WallpaperScanner.FindById(_settings.activeThemeId), false);
            }));
            optsRow.Children.Add(MakeToggleChip("动态视频静音", _settings.videoMuted, delegate
            {
                _settings.videoMuted = !_settings.videoMuted;
                SettingsStore.Save(_settings);
                ApplyThemeChange(WallpaperScanner.FindById(_settings.activeThemeId), false);
            }));
            cardSp.Children.Add(optsRow);

            ctrlCard.Child = cardSp;
            root.Children.Add(ctrlCard);

            // 2. Theme Gallery WrapPanel
            WrapPanel gallery = new WrapPanel { Orientation = Orientation.Horizontal };
            for (int i = 0; i < themes.Count; i++)
            {
                ThemeItem item = themes[i];
                bool isSel = string.Equals(item.id, _settings.activeThemeId, StringComparison.OrdinalIgnoreCase);
                gallery.Children.Add(BuildThemeTile(item, isSel));
            }
            root.Children.Add(gallery);

            sv.Content = root;
            return sv;
        }

        private UIElement MakeToggleChip(string text, bool active, Action onClick)
        {
            Button b = MakeActionPill(
                new TextBlock
                {
                    Text = (active ? "✓ " : "○ ") + text,
                    FontSize = 11,
                    Foreground = active ? Brushes.White : new SolidColorBrush(Color.FromArgb(190, 203, 213, 225))
                },
                new Thickness(9, 4.5, 9, 4.5),
                active
            );
            b.Margin = new Thickness(0, 0, 6, 4);
            b.Click += delegate { onClick(); };
            return b;
        }

        private UIElement BuildThemeTile(ThemeItem item, bool isSelected)
        {
            Color acc = StageBackdropWindow.ParseHex(item.accentHex, Color.FromRgb(56, 189, 248));
            Color sec = StageBackdropWindow.ParseHex(item.secondaryHex, Color.FromRgb(129, 140, 248));

            Border card = new Border
            {
                Width = 186,
                Height = 122,
                CornerRadius = new CornerRadius(9),
                Margin = new Thickness(0, 0, 11, 11),
                BorderThickness = new Thickness(isSelected ? 2.2 : 1),
                BorderBrush = new SolidColorBrush(isSelected ? acc : Color.FromArgb(50, 255, 255, 255)),
                Background = new SolidColorBrush(Color.FromArgb(40, 15, 23, 42)),
                ClipToBounds = true,
                Cursor = Cursors.Hand
            };

            Grid layers = new Grid();
            ImageSource thumb = GetThumbCached(item.previewPath);
            if (thumb != null)
            {
                Image img = new Image { Source = thumb, Stretch = Stretch.UniformToFill };
                RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                layers.Children.Add(img);
            }
            else
            {
                LinearGradientBrush grad = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
                grad.GradientStops.Add(new GradientStop(Color.FromArgb(190, (byte)(acc.R / 2), (byte)(acc.G / 2), (byte)(acc.B / 2)), 0.0));
                grad.GradientStops.Add(new GradientStop(Color.FromArgb(205, (byte)(sec.R / 2), (byte)(sec.G / 2), (byte)(sec.B / 2)), 1.0));
                layers.Children.Add(new Border { Background = grad });
                layers.Children.Add(new TextBlock
                {
                    Text = item.kind == "video" ? "▶ 本地动态 MP4" : "✦ 原生流光极光",
                    FontSize = 11.5,
                    FontWeight = FontWeights.SemiBold,
                    Foreground = new SolidColorBrush(Color.FromArgb(230, 241, 245, 249)),
                    HorizontalAlignment = HorizontalAlignment.Center,
                    VerticalAlignment = VerticalAlignment.Center
                });
            }

            string tag = item.source == "steam"
                ? (item.kind == "video" ? "工坊 · MP4动态" : "Wallpaper Engine")
                : (item.source == "local" ? (item.kind == "video" ? "本地 · MP4" : "本地图片") : "官方内置");
            layers.Children.Add(new Border
            {
                CornerRadius = new CornerRadius(5),
                Padding = new Thickness(6, 2, 6, 2),
                Margin = new Thickness(0, 6, 6, 0),
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Top,
                Background = new SolidColorBrush(item.kind == "video" ? Color.FromArgb(215, 2, 132, 199) : Color.FromArgb(190, 15, 23, 42)),
                Child = new TextBlock { Text = tag, FontSize = 9.5, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White }
            });

            LinearGradientBrush botGrad = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(0, 1) };
            botGrad.GradientStops.Add(new GradientStop(Color.FromArgb(0, 0, 0, 0), 0.0));
            botGrad.GradientStops.Add(new GradientStop(Color.FromArgb(232, 8, 11, 18), 1.0));

            DockPanel botDock = new DockPanel();
            if (isSelected)
            {
                TextBlock chk = new TextBlock { Text = "✓ 生效中", FontSize = 10, FontWeight = FontWeights.Bold, Foreground = new SolidColorBrush(acc), Margin = new Thickness(6, 0, 0, 0) };
                DockPanel.SetDock(chk, Dock.Right);
                botDock.Children.Add(chk);
            }
            botDock.Children.Add(new TextBlock
            {
                Text = item.title,
                FontSize = 11.5,
                FontWeight = FontWeights.SemiBold,
                Foreground = Brushes.White,
                TextTrimming = TextTrimming.CharacterEllipsis
            });
            layers.Children.Add(new Border
            {
                VerticalAlignment = VerticalAlignment.Bottom,
                Padding = new Thickness(8, 12, 8, 7),
                Background = botGrad,
                Child = botDock
            });

            card.Child = layers;
            card.MouseLeftButtonUp += delegate
            {
                ApplyThemeChange(item, true);
                ShowToast("已一键换肤: " + item.title);
            };
            return card;
        }

        private ImageSource GetThumbCached(string path)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path)) return null;
            ImageSource cached;
            if (_thumbCache.TryGetValue(path, out cached)) return cached;
            if (_thumbCache.Count > 100) _thumbCache.Clear();
            try
            {
                BitmapImage bi = new BitmapImage();
                bi.BeginInit();
                bi.CacheOption = BitmapCacheOption.OnLoad;
                bi.CreateOptions = BitmapCreateOptions.IgnoreColorProfile;
                bi.DecodePixelWidth = 220;
                bi.UriSource = new Uri(path, UriKind.Absolute);
                bi.EndInit();
                bi.Freeze();
                _thumbCache[path] = bi;
                return bi;
            }
            catch { return null; }
        }

        private UIElement BuildTargetsView()
        {
            ScrollViewer sv = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(20, 16, 20, 22) };
            StackPanel root = new StackPanel();

            // Header Picker Banner
            Border pickCard = new Border
            {
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(16, 13, 16, 13),
                Margin = new Thickness(0, 0, 0, 14),
                Background = new SolidColorBrush(Color.FromArgb(24, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(46, 255, 255, 255)),
                BorderThickness = new Thickness(1)
            };
            DockPanel pkRow = new DockPanel();
            StackPanel pkBtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };

            if (_customPinnedHwnd != IntPtr.Zero)
            {
                Button clrBtn = MakeActionPill(new TextBlock { Text = "取消自定义锁定", FontSize = 11.5, Foreground = Brushes.White }, new Thickness(10, 6, 10, 6), false);
                clrBtn.Margin = new Thickness(0, 0, 6, 0);
                clrBtn.Click += delegate
                {
                    DesktopWindowEngine.RestoreWindowAlpha(_customPinnedHwnd);
                    _customPinnedHwnd = IntPtr.Zero;
                    OnSyncTick();
                    RefreshAllUi();
                };
                pkBtns.Children.Add(clrBtn);
            }

            Button pickBtn = MakeActionPill(
                new TextBlock
                {
                    Text = _pickModeActive ? "正等待你点选外部窗口..." : "🎯 吸管锁定任意软件窗口",
                    FontSize = 11.5,
                    FontWeight = FontWeights.SemiBold,
                    Foreground = Brushes.White
                },
                new Thickness(12, 6, 12, 6),
                true
            );
            pickBtn.Click += delegate { StartWindowPicker(); };
            pkBtns.Children.Add(pickBtn);
            DockPanel.SetDock(pkBtns, Dock.Right);
            pkRow.Children.Add(pkBtns);

            StackPanel pkLeft = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 12, 0) };
            pkLeft.Children.Add(new TextBlock { Text = "支持任何桌面 AI 客户端与 IDE", FontSize = 13.5, FontWeight = FontWeights.Bold, Foreground = Brushes.White });
            pkLeft.Children.Add(new TextBlock
            {
                Text = "勾选开启后，只要打开对应软件即自动贴上动态壁纸透明膜；若用了小众工具（如 PyCharm / Kimi 桌面端），点右侧「吸管锁定」也能套肤。",
                FontSize = 11,
                Foreground = new SolidColorBrush(Color.FromArgb(185, 203, 213, 225)),
                TextWrapping = TextWrapping.Wrap,
                Margin = new Thickness(0, 3, 0, 0)
            });
            pkRow.Children.Add(pkLeft);
            pickCard.Child = pkRow;
            root.Children.Add(pickCard);

            // Desktop App List Panel
            Border listBox = new Border
            {
                CornerRadius = new CornerRadius(10),
                Background = new SolidColorBrush(Color.FromArgb(22, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(42, 255, 255, 255)),
                BorderThickness = new Thickness(1)
            };
            StackPanel rows = new StackPanel();
            List<DesktopAppProfile> profiles = _lastProfiles.Count > 0 ? _lastProfiles : DesktopWindowEngine.BuildAppProfiles(_lastWindows);
            for (int i = 0; i < profiles.Count; i++)
            {
                DesktopAppProfile p = profiles[i];
                string aid = p.id;
                bool en = !_settings.enabledAppIds.ContainsKey(aid) || _settings.enabledAppIds[aid];

                DockPanel row = new DockPanel { Margin = new Thickness(16, 12, 16, 12) };
                StackPanel rightBtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };

                Button enBtn = MakeActionPill(
                    new TextBlock { Text = en ? "✓ 自动贴肤" : "已禁用", FontSize = 11, Foreground = Brushes.White },
                    new Thickness(10, 5, 10, 5),
                    en
                );
                enBtn.Margin = new Thickness(0, 0, 6, 0);
                enBtn.Click += delegate
                {
                    _settings.enabledAppIds[aid] = !en;
                    SettingsStore.Save(_settings);
                    OnSyncTick();
                    RefreshAllUi();
                };
                rightBtns.Children.Add(enBtn);

                if (p.installed && !p.running)
                {
                    DesktopAppProfile captured = p;
                    Button launchBtn = MakeActionPill(new TextBlock { Text = "启动并套肤 ↗", FontSize = 11, Foreground = Brushes.White }, new Thickness(10, 5, 10, 5), false);
                    launchBtn.Click += delegate
                    {
                        string msg;
                        DesktopWindowEngine.LaunchDesktopApp(captured, out msg);
                        ShowToast(msg);
                    };
                    rightBtns.Children.Add(launchBtn);
                }
                DockPanel.SetDock(rightBtns, Dock.Right);
                row.Children.Add(rightBtns);

                StackPanel left = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
                StackPanel titleLine = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
                titleLine.Children.Add(new Ellipse
                {
                    Width = 7,
                    Height = 7,
                    Margin = new Thickness(0, 0, 7, 0),
                    Fill = new SolidColorBrush(p.running ? Color.FromRgb(52, 211, 153) : Color.FromArgb(120, 148, 163, 184))
                });
                titleLine.Children.Add(new TextBlock { Text = p.name, FontSize = 13.5, FontWeight = FontWeights.Bold, Foreground = Brushes.White });
                left.Children.Add(titleLine);
                left.Children.Add(new TextBlock
                {
                    Text = p.running
                        ? string.Format("检测到 {0} 个活跃窗口 · {1}", p.windowCount, p.activeTitle)
                        : (p.installed ? "本机已安装 · 点击右侧可一键拉起并自动透明贴膜" : "本机暂未检测到安装包"),
                    FontSize = 11,
                    Foreground = new SolidColorBrush(Color.FromArgb(180, 203, 213, 225)),
                    TextTrimming = TextTrimming.CharacterEllipsis,
                    Margin = new Thickness(14, 2, 12, 0)
                });
                row.Children.Add(left);
                rows.Children.Add(row);

                if (i < profiles.Count - 1)
                {
                    rows.Children.Add(new Border { Height = 1, Background = new SolidColorBrush(Color.FromArgb(26, 255, 255, 255)) });
                }
            }
            listBox.Child = rows;
            root.Children.Add(listBox);

            sv.Content = root;
            return sv;
        }

        private static Button MakeActionPill(UIElement content, Thickness pad, bool active, Color? customAccent = null)
        {
            Color acc = customAccent.HasValue ? customAccent.Value : Color.FromRgb(37, 99, 235);
            Border box = new Border
            {
                CornerRadius = new CornerRadius(7),
                Padding = pad,
                Background = new SolidColorBrush(active
                    ? Color.FromArgb(215, acc.R, acc.G, acc.B)
                    : Color.FromArgb(30, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(active ? (byte)160 : (byte)55, 255, 255, 255)),
                BorderThickness = new Thickness(0.9),
                Child = content
            };
            Button btn = new Button
            {
                Cursor = Cursors.Hand,
                BorderThickness = new Thickness(0),
                Background = Brushes.Transparent,
                Padding = new Thickness(0)
            };
            ControlTemplate tpl = new ControlTemplate(typeof(Button));
            tpl.VisualTree = new FrameworkElementFactory(typeof(ContentPresenter));
            btn.Template = tpl;
            btn.Content = box;
            return btn;
        }

        private static ImageSource LoadIconSource()
        {
            try
            {
                string pubDir = Environment.GetEnvironmentVariable("MIRAGEAI_PUBLIC_DIR");
                if (!string.IsNullOrEmpty(pubDir))
                {
                    string p = System.IO.Path.Combine(pubDir, "icon.png");
                    if (File.Exists(p))
                    {
                        byte[] bytes = File.ReadAllBytes(p);
                        BitmapImage bi = new BitmapImage();
                        using (MemoryStream ms = new MemoryStream(bytes))
                        {
                            bi.BeginInit();
                            bi.CacheOption = BitmapCacheOption.OnLoad;
                            bi.StreamSource = ms;
                            bi.EndInit();
                            bi.Freeze();
                        }
                        return bi;
                    }
                }
            }
            catch { }
            return null;
        }

        public static void RenderShowcasePreviewPng(string outPngPath, MirageSettings customSettings)
        {
            MirageSettings s = customSettings ?? new MirageSettings();
            s.activeThemeId = "preset:void-cosmos";
            s.bossKeyHidden = false;
            MirageStudioWindow win = new MirageStudioWindow(s);
            win._demoBuiltInOnly = true;
            win._syncTimer.Stop();
            win._lastProfiles = DesktopWindowEngine.BuildAppProfiles(null);
            for (int i = 0; i < win._lastProfiles.Count; i++)
            {
                if (i < 3) { win._lastProfiles[i].installed = true; win._lastProfiles[i].running = true; win._lastProfiles[i].windowCount = 1; }
            }
            win.RefreshAllUi();
            win._topStatusBadge.Text = "实时透视生效中 · 正在为 Claude Desktop + ChatGPT 桌面端渲染动态皮肤";
            win._shellRoot.Width = 1040;
            win._shellRoot.Height = 640;
            win._shellRoot.InvalidateMeasure();
            win._shellRoot.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
            win._shellRoot.Arrange(new Rect(0, 0, 1040, 640));
            win._shellRoot.UpdateLayout();

            DrawingVisual dv = new DrawingVisual();
            using (DrawingContext dc = dv.RenderOpen())
            {
                LinearGradientBrush bg = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
                bg.GradientStops.Add(new GradientStop(Color.FromRgb(10, 16, 36), 0.0));
                bg.GradientStops.Add(new GradientStop(Color.FromRgb(30, 64, 175), 0.52));
                bg.GradientStops.Add(new GradientStop(Color.FromRgb(56, 189, 248), 1.0));
                dc.DrawRectangle(bg, null, new Rect(0, 0, 1100, 700));
                VisualBrush vb = new VisualBrush(win._shellRoot);
                dc.DrawRectangle(vb, null, new Rect(30, 30, 1040, 640));
            }
            RenderTargetBitmap rtb = new RenderTargetBitmap(1100, 700, 96, 96, PixelFormats.Pbgra32);
            rtb.Render(dv);
            PngBitmapEncoder enc = new PngBitmapEncoder();
            enc.Frames.Add(BitmapFrame.Create(rtb));
            string dir = System.IO.Path.GetDirectoryName(outPngPath);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir)) Directory.CreateDirectory(dir);
            using (FileStream fs = File.Create(outPngPath)) enc.Save(fs);

            // Also render Dual-Desktop Stage Effect Demo (Claude + ChatGPT side-by-side over Void Cosmos domain aura!)
            string stageDemoPath = System.IO.Path.Combine(dir, "preview-stage-effect.png");
            RenderStageEffectCompositePng(stageDemoPath);

            win.ShutdownCleanly();
            win.Close();
        }

        private static void RenderStageEffectCompositePng(string outPath)
        {
            Grid stage = new Grid { Width = 1100, Height = 660 };
            LinearGradientBrush cosmos = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
            cosmos.GradientStops.Add(new GradientStop(Color.FromRgb(6, 11, 28), 0.0));
            cosmos.GradientStops.Add(new GradientStop(Color.FromRgb(18, 42, 92), 0.45));
            cosmos.GradientStops.Add(new GradientStop(Color.FromRgb(10, 16, 40), 1.0));
            stage.Background = cosmos;

            // Luminous Domain Aura Rings + Nebulae (100% original procedural art)
            stage.Children.Add(new Ellipse
            {
                Width = 680,
                Height = 680,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                Fill = new RadialGradientBrush(Color.FromArgb(185, 56, 189, 248), Color.FromArgb(0, 56, 189, 248))
            });
            stage.Children.Add(new Ellipse
            {
                Width = 460,
                Height = 460,
                HorizontalAlignment = HorizontalAlignment.Left,
                VerticalAlignment = VerticalAlignment.Top,
                Margin = new Thickness(90, 60, 0, 0),
                Fill = new RadialGradientBrush(Color.FromArgb(165, 168, 85, 247), Color.FromArgb(0, 168, 85, 247))
            });
            stage.Children.Add(new Ellipse
            {
                Width = 420,
                Height = 420,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                StrokeThickness = 3.2,
                Stroke = new SolidColorBrush(Color.FromArgb(200, 186, 230, 253))
            });

            // Dual Translucent Desktop AI Windows Floating Over the Same Animated Wallpaper!
            Grid dual = new Grid { Margin = new Thickness(34, 34, 34, 34) };
            dual.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            dual.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(24) });
            dual.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            Border leftMock = MakeMockDesktopClientCard(
                "Claude Desktop · 实底 84% 透视",
                "已同步 Wallpaper Engine / 领域·苍蓝星渊",
                "USER: 把分布式锁死锁窗口加上无锁双缓冲，帮我核对竞态条件。\n\nCLAUDE: 已定位到 state_machine.rs 持锁等待通道。改为 RingBuffer 双缓冲后，吞吐从 12k/s 提升到 41k/s：",
                "// ring_wal.rs\npub fn flush_nonblocking(&self) {\n    self.swap_buffers();\n    self.notify_io_worker();\n}",
                "输入给 Claude 的下一句指令...   [Alt+Q 老板键秒变纯原版]",
                Color.FromRgb(56, 189, 248)
            );
            Grid.SetColumn(leftMock, 0);
            dual.Children.Add(leftMock);

            Border rightMock = MakeMockDesktopClientCard(
                "ChatGPT / Codex 桌面端 · 同屏双开",
                "共享底层动画 + 壁纸自动取色极光边框",
                "USER: 帮写一份零依赖 Win32/WPF 单元测试，覆盖高分屏精确贴膜。\n\nCHATGPT: 好的，下面使用 DWMWA_EXTENDED_FRAME_BOUNDS 获取无阴影边框，实测 150% DPI 缩放精确对齐：",
                "// StageAlign.cs\nDwmGetWindowAttribute(hwnd, 9, out rect, 16);\nSetWindowPos(stageHwnd, hwnd, rect.L-2, rect.T-2, w+4, h+4, 0x210);",
                "Ask anything...   [✓ 护眼黑雾遮罩 28%]",
                Color.FromRgb(168, 85, 247)
            );
            Grid.SetColumn(rightMock, 2);
            dual.Children.Add(rightMock);

            stage.Children.Add(dual);
            stage.Measure(new Size(1100, 660));
            stage.Arrange(new Rect(0, 0, 1100, 660));
            stage.UpdateLayout();

            RenderTargetBitmap rtb = new RenderTargetBitmap(1100, 660, 96, 96, PixelFormats.Pbgra32);
            rtb.Render(stage);
            PngBitmapEncoder enc = new PngBitmapEncoder();
            enc.Frames.Add(BitmapFrame.Create(rtb));
            using (FileStream fs = File.Create(outPath)) enc.Save(fs);
        }

        private static Border MakeMockDesktopClientCard(string winTitle, string sub, string chatText, string codeSnippet, string inputHint, Color glow)
        {
            Border win = new Border
            {
                CornerRadius = new CornerRadius(12),
                BorderThickness = new Thickness(2),
                BorderBrush = new SolidColorBrush(Color.FromArgb(225, glow.R, glow.G, glow.B)),
                Background = new SolidColorBrush(Color.FromArgb(190, 14, 18, 29)),
                Padding = new Thickness(20, 16, 20, 16)
            };
            DockPanel dp = new DockPanel();
            Border inp = new Border
            {
                CornerRadius = new CornerRadius(8),
                Padding = new Thickness(12, 9, 12, 9),
                Background = new SolidColorBrush(Color.FromArgb(46, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(72, glow.R, glow.G, glow.B)),
                BorderThickness = new Thickness(1),
                Child = new TextBlock { Text = inputHint, FontSize = 11.5, Foreground = new SolidColorBrush(Color.FromArgb(195, 226, 232, 240)) }
            };
            DockPanel.SetDock(inp, Dock.Bottom);
            dp.Children.Add(inp);

            StackPanel sp = new StackPanel();
            sp.Children.Add(new TextBlock { Text = winTitle, FontSize = 15, FontWeight = FontWeights.Bold, Foreground = Brushes.White });
            sp.Children.Add(new TextBlock { Text = sub, FontSize = 11.5, Foreground = new SolidColorBrush(Color.FromArgb(225, glow.R, glow.G, glow.B)), Margin = new Thickness(0, 3, 0, 14) });
            sp.Children.Add(new Border { Height = 1, Background = new SolidColorBrush(Color.FromArgb(42, 255, 255, 255)), Margin = new Thickness(0, 0, 0, 14) });
            sp.Children.Add(new TextBlock { Text = chatText, FontSize = 13, LineHeight = 22, Foreground = Brushes.White, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 14) });
            sp.Children.Add(new Border
            {
                CornerRadius = new CornerRadius(8),
                Padding = new Thickness(12, 10, 12, 10),
                Background = new SolidColorBrush(Color.FromArgb(135, 7, 10, 18)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(55, 255, 255, 255)),
                BorderThickness = new Thickness(1),
                Child = new TextBlock { Text = codeSnippet, FontFamily = MonoFont, FontSize = 11.5, LineHeight = 19, Foreground = new SolidColorBrush(Color.FromRgb(186, 230, 253)), TextWrapping = TextWrapping.Wrap }
            });
            dp.Children.Add(sp);
            win.Child = dp;
            return win;
        }
    }
}
