using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace MirageAI
{
    // Click-through dynamic wallpaper & glowing rim stage positioned in Z-order IMMEDIATELY behind a target Desktop AI window!
    public class StageBackdropWindow : Window
    {
        private readonly Border _frameRoot;
        private readonly Grid _shaderCanvas;
        private readonly Image _bgImage;
        private readonly MediaElement _bgVideo;
        private readonly Border _dimScrim;
        private readonly Border _domainRipple;
        private readonly Border _neonGlowBorder;
        private readonly ScaleTransform _rippleScale;
        private readonly TranslateTransform _orb1Tf;
        private readonly TranslateTransform _orb2Tf;
        private readonly Border _orb1;
        private readonly Border _orb2;

        private string _curThemeKey = "";
        private IntPtr _ownHwnd = IntPtr.Zero;
        private bool _shownOnce;
        private int _lastL = int.MinValue;
        private int _lastT = int.MinValue;
        private int _lastW = int.MinValue;
        private int _lastH = int.MinValue;
        private readonly DispatcherTimer _animTimer;
        private double _phase;

        public StageBackdropWindow()
        {
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ShowInTaskbar = false;
            ShowActivated = false;
            Focusable = false;
            IsHitTestVisible = false;
            ResizeMode = ResizeMode.NoResize;
            UseLayoutRounding = true;

            Grid layers = new Grid { ClipToBounds = true };

            // Layer 0: Built-in Zero-Copyright Procedural Shader Backdrop
            _shaderCanvas = new Grid();
            _orb1Tf = new TranslateTransform(0, 0);
            _orb2Tf = new TranslateTransform(0, 0);
            _orb1 = new Border
            {
                Width = 420,
                Height = 420,
                CornerRadius = new CornerRadius(210),
                HorizontalAlignment = HorizontalAlignment.Left,
                VerticalAlignment = VerticalAlignment.Top,
                RenderTransform = _orb1Tf,
                IsHitTestVisible = false
            };
            _orb2 = new Border
            {
                Width = 380,
                Height = 380,
                CornerRadius = new CornerRadius(190),
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Bottom,
                RenderTransform = _orb2Tf,
                IsHitTestVisible = false
            };
            _shaderCanvas.Children.Add(_orb1);
            _shaderCanvas.Children.Add(_orb2);
            layers.Children.Add(_shaderCanvas);

            // Layer 1: High-Res Image / GIF Wallpaper
            _bgImage = new Image
            {
                Stretch = Stretch.UniformToFill,
                Visibility = Visibility.Collapsed,
                IsHitTestVisible = false
            };
            RenderOptions.SetBitmapScalingMode(_bgImage, BitmapScalingMode.HighQuality);
            layers.Children.Add(_bgImage);

            // Layer 2: Hardware-Accelerated Looping MP4 Wallpaper (Steam Wallpaper Engine or Local)
            _bgVideo = new MediaElement
            {
                LoadedBehavior = MediaState.Manual,
                UnloadedBehavior = MediaState.Manual,
                Stretch = Stretch.UniformToFill,
                IsMuted = true,
                Visibility = Visibility.Collapsed,
                IsHitTestVisible = false
            };
            _bgVideo.MediaEnded += delegate
            {
                try
                {
                    _bgVideo.Position = TimeSpan.FromMilliseconds(1);
                    _bgVideo.Play();
                }
                catch { }
            };
            _bgVideo.MediaFailed += delegate
            {
                _bgVideo.Visibility = Visibility.Collapsed;
            };
            layers.Children.Add(_bgVideo);

            // Layer 3: Readability Darkness Veil (slider controlled)
            _dimScrim = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(72, 6, 9, 16)),
                IsHitTestVisible = false
            };
            layers.Children.Add(_dimScrim);

            // Layer 4: Domain Expansion Ripple Burst Effect ("领域展开" transition flash)
            _rippleScale = new ScaleTransform(0.2, 0.2);
            _domainRipple = new Border
            {
                Width = 480,
                Height = 480,
                CornerRadius = new CornerRadius(240),
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                RenderTransformOrigin = new Point(0.5, 0.5),
                RenderTransform = _rippleScale,
                Opacity = 0.0,
                BorderThickness = new Thickness(4),
                IsHitTestVisible = false
            };
            layers.Children.Add(_domainRipple);

            // Layer 5: Neon Accent Halo Rim
            _neonGlowBorder = new Border
            {
                CornerRadius = new CornerRadius(10),
                BorderThickness = new Thickness(2.2),
                IsHitTestVisible = false
            };
            layers.Children.Add(_neonGlowBorder);

            _frameRoot = new Border
            {
                CornerRadius = new CornerRadius(10),
                ClipToBounds = true,
                Child = layers
            };
            Content = _frameRoot;

            SourceInitialized += delegate
            {
                _ownHwnd = new WindowInteropHelper(this).Handle;
                if (_ownHwnd != IntPtr.Zero)
                {
                    int ex = DesktopWindowEngine.GetWindowLong(_ownHwnd, DesktopWindowEngine.GWL_EXSTYLE);
                    DesktopWindowEngine.SetWindowLong(
                        _ownHwnd,
                        DesktopWindowEngine.GWL_EXSTYLE,
                        ex | DesktopWindowEngine.WS_EX_TRANSPARENT | DesktopWindowEngine.WS_EX_TOOLWINDOW | DesktopWindowEngine.WS_EX_NOACTIVATE
                    );
                }
            };

            _animTimer = new DispatcherTimer();
            _animTimer.Interval = TimeSpan.FromMilliseconds(33);
            _animTimer.Tick += delegate
            {
                if (!IsVisible || _shaderCanvas.Visibility != Visibility.Visible) return;
                _phase += 0.032;
                _orb1Tf.X = Math.Sin(_phase) * 75.0 - 40.0;
                _orb1Tf.Y = Math.Cos(_phase * 0.8) * 55.0 - 30.0;
                _orb2Tf.X = Math.Cos(_phase * 0.7) * 65.0 + 30.0;
                _orb2Tf.Y = Math.Sin(_phase * 0.9) * 50.0 + 30.0;
            };
        }

        public IntPtr HwndHandle
        {
            get { return _ownHwnd; }
        }

        public static Color ParseHex(string hex, Color fallback)
        {
            try
            {
                if (!string.IsNullOrEmpty(hex))
                {
                    object obj = ColorConverter.ConvertFromString(hex);
                    if (obj is Color) return (Color)obj;
                }
            }
            catch { }
            return fallback;
        }

        public void SyncThemeAndStyle(ThemeItem theme, MirageSettings settings, bool triggerBurstIfChanged)
        {
            if (theme == null) theme = WallpaperScanner.GetBuiltInPresets()[0];
            Color accent = ParseHex(theme.accentHex, Color.FromRgb(56, 189, 248));
            Color second = ParseHex(theme.secondaryHex, Color.FromRgb(129, 140, 248));

            int dimPct = settings != null ? Math.Max(0, Math.Min(85, settings.stageDimPct)) : 28;
            byte dimA = (byte)Math.Round(dimPct * 2.55);
            _dimScrim.Background = new SolidColorBrush(Color.FromArgb(dimA, 7, 10, 18));

            bool useAutoBorder = settings == null || settings.autoAccentBorder;
            if (useAutoBorder)
            {
                LinearGradientBrush rimGrad = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
                rimGrad.GradientStops.Add(new GradientStop(Color.FromArgb(220, accent.R, accent.G, accent.B), 0.0));
                rimGrad.GradientStops.Add(new GradientStop(Color.FromArgb(165, second.R, second.G, second.B), 0.5));
                rimGrad.GradientStops.Add(new GradientStop(Color.FromArgb(220, accent.R, accent.G, accent.B), 1.0));
                _neonGlowBorder.BorderBrush = rimGrad;
            }
            else
            {
                _neonGlowBorder.BorderBrush = new SolidColorBrush(Color.FromArgb(95, 255, 255, 255));
            }

            if (settings != null)
            {
                _bgVideo.IsMuted = settings.videoMuted;
            }

            string newKey = (theme.id ?? "") + "|" + (theme.mediaPath ?? "");
            if (_curThemeKey == newKey) return;
            bool wasInitialized = !string.IsNullOrEmpty(_curThemeKey);
            _curThemeKey = newKey;

            // Update procedural shader colors even behind media as instant fallback
            LinearGradientBrush baseBg = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
            baseBg.GradientStops.Add(new GradientStop(Color.FromRgb(8, 12, 24), 0.0));
            baseBg.GradientStops.Add(new GradientStop(Color.FromArgb(255, (byte)(accent.R / 4), (byte)(accent.G / 4), (byte)(accent.B / 3)), 0.52));
            baseBg.GradientStops.Add(new GradientStop(Color.FromRgb(10, 10, 20), 1.0));
            _shaderCanvas.Background = baseBg;

            _orb1.Background = new RadialGradientBrush(Color.FromArgb(170, accent.R, accent.G, accent.B), Color.FromArgb(0, accent.R, accent.G, accent.B));
            _orb2.Background = new RadialGradientBrush(Color.FromArgb(155, second.R, second.G, second.B), Color.FromArgb(0, second.R, second.G, second.B));

            bool loadedMedia = false;
            if (theme.kind == "video" && !string.IsNullOrEmpty(theme.mediaPath) && File.Exists(theme.mediaPath))
            {
                try
                {
                    _bgImage.Source = null;
                    _bgImage.Visibility = Visibility.Collapsed;
                    _shaderCanvas.Visibility = Visibility.Collapsed;
                    _animTimer.Stop();
                    _bgVideo.Source = new Uri(theme.mediaPath, UriKind.Absolute);
                    _bgVideo.Visibility = Visibility.Visible;
                    _bgVideo.Play();
                    loadedMedia = true;
                }
                catch { }
            }
            else if (theme.kind == "image" && !string.IsNullOrEmpty(theme.mediaPath) && File.Exists(theme.mediaPath))
            {
                try
                {
                    _bgVideo.Stop();
                    _bgVideo.Source = null;
                    _bgVideo.Visibility = Visibility.Collapsed;
                    _shaderCanvas.Visibility = Visibility.Collapsed;
                    _animTimer.Stop();

                    BitmapImage bi = new BitmapImage();
                    bi.BeginInit();
                    bi.CacheOption = BitmapCacheOption.OnLoad;
                    bi.CreateOptions = BitmapCreateOptions.IgnoreColorProfile;
                    bi.DecodePixelWidth = 1920;
                    bi.UriSource = new Uri(theme.mediaPath, UriKind.Absolute);
                    bi.EndInit();
                    bi.Freeze();
                    _bgImage.Source = bi;
                    _bgImage.Visibility = Visibility.Visible;
                    loadedMedia = true;
                }
                catch { }
            }

            if (!loadedMedia)
            {
                try { _bgVideo.Stop(); _bgVideo.Source = null; } catch { }
                _bgVideo.Visibility = Visibility.Collapsed;
                _bgImage.Source = null;
                _bgImage.Visibility = Visibility.Collapsed;
                _shaderCanvas.Visibility = Visibility.Visible;
                if (IsVisible) _animTimer.Start();
            }

            if (wasInitialized && triggerBurstIfChanged && (settings == null || settings.domainBurstEnabled) && IsVisible)
            {
                TriggerDomainExpansionBurst(accent, second);
            }
        }

        public void TriggerDomainExpansionBurst(Color accent, Color second)
        {
            _domainRipple.BorderBrush = new SolidColorBrush(Color.FromArgb(240, accent.R, accent.G, accent.B));
            _domainRipple.Background = new RadialGradientBrush(
                Color.FromArgb(145, accent.R, accent.G, accent.B),
                Color.FromArgb(0, second.R, second.G, second.B)
            );

            DoubleAnimation sx = new DoubleAnimation(0.18, 3.6, TimeSpan.FromMilliseconds(560));
            sx.EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut };
            DoubleAnimation op = new DoubleAnimation(0.95, 0.0, TimeSpan.FromMilliseconds(600));
            op.EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut };

            _rippleScale.BeginAnimation(ScaleTransform.ScaleXProperty, sx);
            _rippleScale.BeginAnimation(ScaleTransform.ScaleYProperty, sx);
            _domainRipple.BeginAnimation(OpacityProperty, op);
        }

        public void AlignBehindTargetWindow(TrackedWindowInfo target)
        {
            if (target == null || target.Hwnd == IntPtr.Zero) return;
            if (!_shownOnce)
            {
                double dpi = target.DpiScale > 0 ? target.DpiScale : 1.0;
                Left = target.PixelLeft / dpi;
                Top = target.PixelTop / dpi;
                Width = target.PixelWidth / dpi;
                Height = target.PixelHeight / dpi;
                Show();
                _shownOnce = true;
                if (_shaderCanvas.Visibility == Visibility.Visible) _animTimer.Start();
                if (_bgVideo.Visibility == Visibility.Visible)
                {
                    try { _bgVideo.Play(); } catch { }
                }
            }
            else if (!IsVisible)
            {
                Show();
                if (_shaderCanvas.Visibility == Visibility.Visible) _animTimer.Start();
                if (_bgVideo.Visibility == Visibility.Visible)
                {
                    try { _bgVideo.Play(); } catch { }
                }
            }

            if (_ownHwnd != IntPtr.Zero)
            {
                int nx = target.PixelLeft - 2;
                int ny = target.PixelTop - 2;
                int nw = target.PixelWidth + 4;
                int nh = target.PixelHeight + 4;
                bool zOrderMatches = DesktopWindowEngine.GetWindow(target.Hwnd, DesktopWindowEngine.GW_HWNDNEXT) == _ownHwnd;
                if (!zOrderMatches || nx != _lastL || ny != _lastT || nw != _lastW || nh != _lastH)
                {
                    _lastL = nx;
                    _lastT = ny;
                    _lastW = nw;
                    _lastH = nh;
                    DesktopWindowEngine.SetWindowPos(
                        _ownHwnd,
                        target.Hwnd,
                        nx,
                        ny,
                        nw,
                        nh,
                        DesktopWindowEngine.SWP_NOACTIVATE | DesktopWindowEngine.SWP_SHOWWINDOW | DesktopWindowEngine.SWP_NOOWNERZORDER
                    );
                }
            }
        }

        public void PauseAndHide()
        {
            _lastL = int.MinValue;
            _animTimer.Stop();
            try { if (_bgVideo.Visibility == Visibility.Visible) _bgVideo.Pause(); } catch { }
            if (IsVisible) Hide();
        }
    }
}
