using System;
using System.Globalization;
using System.Text.Json;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;

namespace ProjectXenon
{
    public class BridgeMessage
    {
        public string action { get; set; }
        public string url { get; set; }
        public float zoom { get; set; } = 1.0f;
        public int hintSec { get; set; } = 10;
        public string cursorMode { get; set; } = "off"; // "off" | "on" | "outside-tv"
    }

    public class Program : NUIApplication
    {
        private const string LogTag = "Xenon";
        private static readonly Color BgColor = new Color(0.059f, 0.090f, 0.118f, 1.0f);

        private WebView _webView;
        private ImageView _cursorView;
        private string _homeUrl;

        private const int CursorHotspotX = 4;
        private const int CursorHotspotY = 3;

        private bool _isExternalSite;
        private bool _cursorEnabled;
        private float _activeZoom = 1.0f;
        private int _hintSec = 10;
        private string _activeCursorMode = "off";

        private int _screenW = 1920;
        private int _screenH = 1080;
        private int _cursorX = 960;
        private int _cursorY = 540;
        private const int CursorStep = 8;
        private const int MaxCursorStep = 16;
        private Animation _cursorAnim;
        private int _lastCursorDirX;
        private int _lastCursorDirY;
        private int _cursorStreak;
        private long _lastCursorMoveTicks;

        private string _lastKeySig = "";
        private uint _lastKeyTime;
        private long _lastKeyTicks;

        protected override void OnCreate()
        {
            base.OnCreate();

            var resDir = Current.DirectoryInfo.Resource;
            var indexPath = System.IO.Path.Combine(resDir, "web", "index.html");
            _homeUrl = new Uri(indexPath).AbsoluteUri;

            var window = Window.Default;
            window.BackgroundColor = BgColor;
            window.KeyEvent += OnWindowKeyEvent;
            window.Resized += OnWindowResized;

            UpdateScreenSize(window.WindowSize);

            _webView = new WebView
            {
                Position2D = new Position2D(0, 0),
                Size2D = new Size2D(_screenW, _screenH),
                WidthResizePolicy = ResizePolicyType.FillToParent,
                HeightResizePolicy = ResizePolicyType.FillToParent,
                ContentBackgroundColor = BgColor,
                EnableJavaScript = true,
                LoadImagesAutomatically = true,
                MouseEventsEnabled = true,
                KeyEventsEnabled = true,
                VideoHoleEnabled = true,
                CursorEnabledByClient = false,
                PageZoomFactor = 1.0f,
                Focusable = true
            };

            _webView.AddJavaScriptMessageHandler("xenonBridge", OnBridgeMessage);
            _webView.UrlChanged += OnUrlChanged;
            _webView.PageLoadFinished += OnPageLoadFinished;
            _webView.KeyEvent += OnWebViewKeyEvent;

            window.Add(_webView);

            var cursorPath = System.IO.Path.Combine(resDir, "web", "assets", "cursor.svg");
            _cursorView = new ImageView
            {
                Size2D = new Size2D(26, 26),
                Position2D = new Position2D(_cursorX - CursorHotspotX, _cursorY - CursorHotspotY),
                DesiredWidth = 52,
                DesiredHeight = 52,
                ResourceUrl = cursorPath,
                Sensitive = false
            };
            _cursorView.Hide();
            window.Add(_cursorView);

            FocusWebView();
            GoHome();
        }

        private void UpdateScreenSize(Size2D size)
        {
            if (size == null || size.Width <= 0 || size.Height <= 0) return;
            _screenW = size.Width;
            _screenH = size.Height;
            _cursorX = Math.Max(16, Math.Min(_screenW - 16, _cursorX));
            _cursorY = Math.Max(16, Math.Min(_screenH - 16, _cursorY));
        }

        private void OnWindowResized(object sender, Window.ResizedEventArgs e)
        {
            UpdateScreenSize(e?.WindowSize);
            if (_webView != null)
            {
                _webView.Size2D = new Size2D(_screenW, _screenH);
            }
        }

        private void FocusWebView()
        {
            if (_webView == null) return;
            try
            {
                FocusManager.Instance.SetCurrentFocusView(_webView);
            }
            catch (Exception ex)
            {
                Tizen.Log.Warn(LogTag, $"SetCurrentFocusView failed: {ex.Message}");
            }
        }

        private void GoHome()
        {
            _isExternalSite = false;
            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
            FocusWebView();
        }

        private void OpenExternalSite(string url, float zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _activeZoom = zoom > 0.2f ? zoom : 1.0f;
            _hintSec = Math.Max(0, Math.Min(30, hintSec));
            _activeCursorMode = string.IsNullOrWhiteSpace(cursorMode) ? "off" : cursorMode;
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;

            _webView.PageZoomFactor = _activeZoom;
            _webView.LoadUrl(url);
            FocusWebView();
            ApplyCursorRule(url);
        }

        private void OnBridgeMessage(string raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return;
            try
            {
                var msg = JsonSerializer.Deserialize<BridgeMessage>(raw);
                if (msg == null) return;

                switch (msg.action)
                {
                    case "openSite":
                        OpenExternalSite(msg.url, msg.zoom, msg.hintSec, msg.cursorMode);
                        break;
                    case "goHome":
                        GoHome();
                        break;
                    case "toggleCursor":
                        SetCursorEnabled(!_cursorEnabled, showToast: true);
                        break;
                    case "exit":
                        Exit();
                        break;
                }
            }
            catch (Exception ex)
            {
                Tizen.Log.Warn(LogTag, $"Bridge parse error: {ex.Message}");
            }
        }

        private void OnUrlChanged(object sender, WebViewUrlChangedEventArgs e)
        {
            if (!_isExternalSite) return;
            ApplyCursorRule(_webView.Url);
        }

        private void OnPageLoadFinished(object sender, WebViewPageLoadEventArgs e)
        {
            FocusWebView();

            var url = !string.IsNullOrEmpty(e?.PageUrl) ? e.PageUrl : _webView.Url;
            if (!_isExternalSite)
            {
                _webView.PageZoomFactor = 1.0f;
                return;
            }

            if (!string.IsNullOrEmpty(url) && !url.StartsWith("file://", StringComparison.OrdinalIgnoreCase))
            {
                if (Math.Abs(_activeZoom - 1.0f) > 0.01f) _webView.PageZoomFactor = _activeZoom;
                ApplyCursorRule(url);
                InjectColorKeyPopup(_hintSec);
            }
        }

        private void ApplyCursorRule(string url)
        {
            if (_activeCursorMode == "on")
            {
                SetCursorEnabled(true, showToast: false);
                return;
            }
            if (_activeCursorMode == "outside-tv" && !string.IsNullOrEmpty(url))
            {
                bool onTvPath = false;
                try
                {
                    var path = new Uri(url).AbsolutePath.ToLowerInvariant();
                    onTvPath = path == "/tv" || path.StartsWith("/tv/");
                }
                catch
                {
                    onTvPath = url.ToLowerInvariant().Contains("/tv");
                }
                SetCursorEnabled(!onTvPath, showToast: false);
                return;
            }
            SetCursorEnabled(false, showToast: false);
        }

        private void SetCursorEnabled(bool enabled, bool showToast)
        {
            _cursorEnabled = enabled;
            _cursorStreak = 0;
            _lastCursorDirX = 0;
            _lastCursorDirY = 0;
            if (_cursorAnim != null)
            {
                _cursorAnim.Stop();
                _cursorAnim.Dispose();
                _cursorAnim = null;
            }
            if (enabled)
            {
                _cursorX = Math.Max(16, Math.Min(_screenW - 16, _cursorX));
                _cursorY = Math.Max(16, Math.Min(_screenH - 16, _cursorY));
                _cursorView.Position2D = new Position2D(_cursorX - CursorHotspotX, _cursorY - CursorHotspotY);
                _cursorView.Show();
                _cursorView.RaiseToTop();
            }
            else
            {
                _cursorView.Hide();
            }

            if (showToast && _isExternalSite)
            {
                ShowToast(enabled ? "Cursor on" : "Cursor off");
            }
        }

        private void MoveCursor(int dirX, int dirY)
        {
            var nowTicks = DateTime.UtcNow.Ticks;
            var elapsedMs = (nowTicks - _lastCursorMoveTicks) / TimeSpan.TicksPerMillisecond;
            if (dirX == _lastCursorDirX && dirY == _lastCursorDirY && elapsedMs < 240)
            {
                _cursorStreak = Math.Min(8, _cursorStreak + 1);
            }
            else
            {
                _cursorStreak = 0;
            }
            _lastCursorDirX = dirX;
            _lastCursorDirY = dirY;
            _lastCursorMoveTicks = nowTicks;

            var step = Math.Min(MaxCursorStep, CursorStep + _cursorStreak);
            _cursorX = Math.Max(8, Math.Min(_screenW - 8, _cursorX + dirX * step));
            _cursorY = Math.Max(8, Math.Min(_screenH - 8, _cursorY + dirY * step));

            try
            {
                if (_cursorAnim != null)
                {
                    _cursorAnim.Stop();
                    _cursorAnim.Dispose();
                    _cursorAnim = null;
                }
                _cursorAnim = new Animation(85);
                _cursorAnim.AnimateTo(
                    _cursorView,
                    "Position",
                    new Position(_cursorX - CursorHotspotX, _cursorY - CursorHotspotY, 0),
                    0,
                    85,
                    new AlphaFunction(AlphaFunction.BuiltinFunctions.EaseOut)
                );
                _cursorAnim.Play();
            }
            catch
            {
                _cursorView.Position2D = new Position2D(_cursorX - CursorHotspotX, _cursorY - CursorHotspotY);
            }

            if (_cursorY >= _screenH - 60 && dirY > 0) _webView.ScrollBy(0, 80);
            if (_cursorY <= 60 && dirY < 0) _webView.ScrollBy(0, -80);

            var inv = CultureInfo.InvariantCulture;
            var cssX = ((int)Math.Round(_cursorX / _activeZoom)).ToString(inv);
            var cssY = ((int)Math.Round(_cursorY / _activeZoom)).ToString(inv);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var el = document.elementFromPoint({cssX}, {cssY});
                    if (!el) return;
                    el.dispatchEvent(new MouseEvent('mousemove', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                    el.dispatchEvent(new MouseEvent('mouseover', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                }})();
            ");
        }

        private void ClickAtCursor()
        {
            var inv = CultureInfo.InvariantCulture;
            var cssX = ((int)Math.Round(_cursorX / _activeZoom)).ToString(inv);
            var cssY = ((int)Math.Round(_cursorY / _activeZoom)).ToString(inv);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var el = document.elementFromPoint({cssX}, {cssY});
                    if (!el) return;
                    el.dispatchEvent(new PointerEvent('pointerdown', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                    el.dispatchEvent(new MouseEvent('mousedown', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                    el.dispatchEvent(new PointerEvent('pointerup', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                    el.dispatchEvent(new MouseEvent('mouseup', {{ bubbles: true, cancelable: true, clientX: {cssX}, clientY: {cssY} }}));
                    if (typeof el.focus === 'function') el.focus();
                    if (typeof el.click === 'function') el.click();
                }})();
            ");
        }

        private void InjectColorKeyPopup(int seconds)
        {
            if (seconds <= 0) return;
            var ms = seconds * 1000;
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var old = document.getElementById('xenon-native-hint');
                    if (old) old.remove();
                    var bar = document.createElement('div');
                    bar.id = 'xenon-native-hint';
                    bar.style.cssText = 'position:fixed;bottom:34px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:22px;padding:14px 26px;border-radius:999px;background:rgba(15,23,30,0.92);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.6);color:#f2f5f7;font-family:system-ui,sans-serif;font-size:16px;font-weight:600;z-index:2147483647;pointer-events:none;transition:opacity 420ms ease,transform 420ms ease;';
                    var items = [['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#3b82f6','Launcher']];
                    items.forEach(function(it) {{
                        var s = document.createElement('span');
                        s.style.cssText = 'display:inline-flex;align-items:center;gap:9px;white-space:nowrap;';
                        var d = document.createElement('span');
                        d.style.cssText = 'width:13px;height:13px;border-radius:50%;background:' + it[0] + ';display:inline-block;';
                        s.appendChild(d);
                        s.appendChild(document.createTextNode(it[1]));
                        bar.appendChild(s);
                    }});
                    document.body.appendChild(bar);
                    setTimeout(function() {{
                        bar.style.opacity = '0';
                        bar.style.transform = 'translateX(-50%) translateY(12px)';
                        setTimeout(function() {{ bar.remove(); }}, 440);
                    }}, {ms});
                }})();
            ");
        }

        private void ShowToast(string text)
        {
            var safe = text.Replace("'", "\\'");
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var old = document.getElementById('xenon-native-toast');
                    if (old) old.remove();
                    var t = document.createElement('div');
                    t.id = 'xenon-native-toast';
                    t.textContent = '{safe}';
                    t.style.cssText = 'position:fixed;bottom:34px;left:50%;transform:translateX(-50%);padding:12px 24px;border-radius:999px;background:#e6eef5;color:#0f171e;font-family:system-ui,sans-serif;font-size:15px;font-weight:700;z-index:2147483647;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.4);';
                    document.body.appendChild(t);
                    setTimeout(function() {{ t.remove(); }}, 1300);
                }})();
            ");
        }

        private static string MapRemoteAction(string name, int code)
        {
            if (name == "Left" || name == "ArrowLeft" || code == 37) return "left";
            if (name == "Right" || name == "ArrowRight" || code == 39) return "right";
            if (name == "Up" || name == "ArrowUp" || code == 38) return "up";
            if (name == "Down" || name == "ArrowDown" || code == 40) return "down";
            if (name == "Return" || name == "Select" || name == "KP_Enter" || name == "XF86Select" || name == "Enter" || code == 13) return "enter";
            if (name == "XF86Back" || name == "Escape" || name == "Back" || code == 10009 || code == 27) return "back";
            if (name == "XF86Red" || name == "ColorF0Red" || name == "Red" || code == 403) return "red";
            if (name == "XF86Green" || name == "ColorF1Green" || name == "Green" || code == 404) return "green";
            if (name == "XF86Yellow" || name == "ColorF2Yellow" || name == "Yellow" || code == 405) return "yellow";
            if (name == "XF86Blue" || name == "ColorF3Blue" || name == "Blue" || code == 406) return "blue";
            if (name == "XF86AudioPlay" || name == "XF86AudioPause" || name == "XF86AudioPlayPause" || name == "XF86PlayPause" || code == 415 || code == 19 || code == 10252) return "playpause";
            if (name == "XF86AudioStop" || code == 413) return "stop";
            if (name == "XF86AudioRewind" || name == "XF86AudioPrev" || code == 412) return "rewind";
            if (name == "XF86AudioForward" || name == "XF86AudioNext" || code == 417) return "ff";
            if (name == "XF86Info" || name == "Info" || code == 457) return "info";
            return null;
        }

        private bool IsDuplicateKeyEvent(Key key)
        {
            var sig = $"{key.KeyPressedName}:{key.KeyCode}";
            var nowTicks = DateTime.UtcNow.Ticks;
            if (key.Time != 0 && key.Time == _lastKeyTime && sig == _lastKeySig)
            {
                return true;
            }
            if (sig == _lastKeySig && (nowTicks - _lastKeyTicks) < TimeSpan.TicksPerMillisecond * 40)
            {
                return true;
            }
            _lastKeySig = sig;
            _lastKeyTime = key.Time;
            _lastKeyTicks = nowTicks;
            return false;
        }

        private bool HandleRemoteKey(Key key)
        {
            if (key == null || key.State != Key.StateType.Down) return false;
            if (IsDuplicateKeyEvent(key)) return false;

            var name = key.KeyPressedName ?? "";
            var code = key.KeyCode;
            var action = MapRemoteAction(name, code);

            Tizen.Log.Info(LogTag, $"Key name='{name}' code={code} action='{action}' external={_isExternalSite}");
            if (action == null) return false;

            if (_isExternalSite)
            {
                if (action == "red") { _webView.ReloadWithoutCache(); ShowToast("Refreshed"); return true; }
                if (action == "green") { SetCursorEnabled(!_cursorEnabled, showToast: true); return true; }
                if (action == "blue") { GoHome(); return true; }
                if (action == "back")
                {
                    if (_cursorEnabled) SetCursorEnabled(false, showToast: true);
                    else if (_webView.CanGoBack()) _webView.GoBack();
                    else GoHome();
                    return true;
                }

                if (_cursorEnabled)
                {
                    if (action == "left") { MoveCursor(-1, 0); return true; }
                    if (action == "right") { MoveCursor(1, 0); return true; }
                    if (action == "up") { MoveCursor(0, -1); return true; }
                    if (action == "down") { MoveCursor(0, 1); return true; }
                    if (action == "enter") { ClickAtCursor(); return true; }
                }
                return false;
            }

            // Inside Xenon's own UI (Launcher / Xenon+ / Addons / Settings)
            _webView.EvaluateJavaScript(
                $"window.Xenon && window.Xenon.app && typeof window.Xenon.app.handleNativeAction === 'function' && window.Xenon.app.handleNativeAction('{action}');"
            );

            // Consume system/color/media/back keys so TV shell or iframes don't steal them.
            // Let D-pad/Enter fall through to Chromium as well so text inputs still work
            // (js/app.js deduplicates cross-source echoes within 160ms).
            return action == "back" || action == "red" || action == "green" || action == "yellow" || action == "blue"
                || action == "playpause" || action == "stop" || action == "rewind" || action == "ff" || action == "info";
        }

        private bool OnWebViewKeyEvent(object sender, View.KeyEventArgs e)
        {
            return HandleRemoteKey(e?.Key);
        }

        private void OnWindowKeyEvent(object sender, Window.KeyEventArgs e)
        {
            HandleRemoteKey(e?.Key);
        }

        static void Main(string[] args)
        {
            var app = new Program();
            app.Run(args);
        }
    }
}
