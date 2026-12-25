using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.Json;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;

namespace ProjectXenon
{
    public class PlayerEntry
    {
        public string name { get; set; }
        public string url { get; set; }
    }

    public class BridgeMessage
    {
        public string action { get; set; }
        public string url { get; set; }
        public float zoom { get; set; } = 1.0f;
        public int hintSec { get; set; } = 10;
        public string cursorMode { get; set; } = "off"; // "off" | "on" | "outside-tv"
        public List<PlayerEntry> players { get; set; }
        public int playerIdx { get; set; }
    }

    public class Program : NUIApplication
    {
        private const string LogTag = "Xenon";
        private static readonly Color BgColor = new Color(0.059f, 0.090f, 0.118f, 1.0f);

        private WebView _webView;
        private ImageView _cursorView;
        private string _homeUrl;

        private const int BaseCursorSize = 32;
        private const int BaseCursorHotspotX = 5;
        private const int BaseCursorHotspotY = 4;
        private const int BaseCursorStep = 8;
        private const int BaseMaxCursorStep = 16;

        private bool _isExternalSite;
        private bool _isPlayerMode;
        private bool _pendingReturnToHub;
        private List<PlayerEntry> _playerEntries = new List<PlayerEntry>();
        private int _playerIdx;
        private bool _cursorEnabled;
        private float _activeZoom = 1.0f;
        private int _hintSec = 10;
        private string _activeCursorMode = "off";

        private int _screenW = 1920;
        private int _screenH = 1080;
        private float _dpiScale = 1.0f;
        private int _cursorSize = BaseCursorSize;
        private int _cursorHotspotX = BaseCursorHotspotX;
        private int _cursorHotspotY = BaseCursorHotspotY;
        private int _cursorX = 960;
        private int _cursorY = 540;
        private Animation _cursorAnim;
        private int _lastCursorDirX;
        private int _lastCursorDirY;
        private int _cursorStreak;
        private long _lastCursorMoveTicks;
        private long _lastHoverEvalTicks;

        private string _lastKeySig = "";
        private uint _lastKeyTime;
        private long _lastKeyTicks;

        protected override void OnCreate()
        {
            base.OnCreate();

            var resDir = Current.DirectoryInfo.Resource;
            var indexPath = System.IO.Path.Combine(resDir, "web", "index.html");
            _homeUrl = new Uri(indexPath).AbsoluteUri;

#if NET8_0_OR_GREATER
            var window = Window.Default;
#else
            var window = Window.Instance;
#endif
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
                TileCoverAreaMultiplier = 1.5f,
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
                Size2D = new Size2D(_cursorSize, _cursorSize),
                Position2D = new Position2D(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY),
                DesiredWidth = _cursorSize * 2,
                DesiredHeight = _cursorSize * 2,
                ResourceUrl = cursorPath,
                Sensitive = false
            };
            _cursorView.Hide();
            window.Add(_cursorView);
            ApplyCursorScale();

            FocusWebView();
            GoHome();
        }

        private void ApplyCursorScale()
        {
            _dpiScale = Math.Max(0.5f, Math.Min(2.5f, _screenH / 1080.0f));
            _cursorSize = Math.Max(14, (int)Math.Round(BaseCursorSize * _dpiScale));
            _cursorHotspotX = (int)Math.Round(BaseCursorHotspotX * _dpiScale);
            _cursorHotspotY = (int)Math.Round(BaseCursorHotspotY * _dpiScale);
            if (_cursorView != null)
            {
                _cursorView.Size2D = new Size2D(_cursorSize, _cursorSize);
                _cursorView.DesiredWidth = _cursorSize * 2;
                _cursorView.DesiredHeight = _cursorSize * 2;
                _cursorView.Position2D = new Position2D(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
            }
            Tizen.Log.Info(LogTag, $"Screen {_screenW}x{_screenH} dpiScale={_dpiScale:F2} cursor={_cursorSize}px");
        }

        private void UpdateScreenSize(Size2D size)
        {
            if (size == null || size.Width <= 0 || size.Height <= 0) return;
            _screenW = size.Width;
            _screenH = size.Height;
            _cursorX = Math.Max(16, Math.Min(_screenW - 16, _cursorX));
            _cursorY = Math.Max(16, Math.Min(_screenH - 16, _cursorY));
            ApplyCursorScale();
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
            _isPlayerMode = false;
            _pendingReturnToHub = false;
            _playerEntries.Clear();
            _playerIdx = 0;
            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
            FocusWebView();
        }

        private void ReturnToHub()
        {
            _isExternalSite = false;
            _isPlayerMode = false;
            _pendingReturnToHub = true;
            _playerEntries.Clear();
            _playerIdx = 0;
            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
            FocusWebView();
        }

        private void OpenPlayer(string url, List<PlayerEntry> players, int playerIdx, int hintSec)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _isPlayerMode = true;
            _pendingReturnToHub = false;
            _playerEntries = players ?? new List<PlayerEntry>();
            _playerIdx = _playerEntries.Count > 0 ? Math.Max(0, Math.Min(_playerEntries.Count - 1, playerIdx)) : 0;
            _activeZoom = 1.0f;
            _hintSec = Math.Max(0, Math.Min(30, hintSec));
            _activeCursorMode = "on";
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;

            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(url);
            FocusWebView();
            SetCursorEnabled(true, showToast: false);
        }

        private void SwitchNextPlayer()
        {
            if (!_isPlayerMode || _playerEntries.Count < 2) return;
            _playerIdx = (_playerIdx + 1) % _playerEntries.Count;
            var next = _playerEntries[_playerIdx];
            if (next == null || string.IsNullOrWhiteSpace(next.url)) return;
            _webView.LoadUrl(next.url);
            FocusWebView();
            ShowToast(string.IsNullOrWhiteSpace(next.name) ? "Next player" : next.name);
        }

        private void OpenExternalSite(string url, float zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _isPlayerMode = false;
            _pendingReturnToHub = false;
            _playerEntries.Clear();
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
                    case "openPlayer":
                        OpenPlayer(msg.url, msg.players, msg.playerIdx, msg.hintSec);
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
            if (!_isExternalSite || _isPlayerMode) return;
            ApplyCursorRule(_webView.Url);
        }

        private void OnPageLoadFinished(object sender, WebViewPageLoadEventArgs e)
        {
            FocusWebView();

            var url = !string.IsNullOrEmpty(e?.PageUrl) ? e.PageUrl : _webView.Url;
            if (!_isExternalSite)
            {
                _webView.PageZoomFactor = 1.0f;
                if (_pendingReturnToHub)
                {
                    _pendingReturnToHub = false;
                    _webView.EvaluateJavaScript("window.Xenon && window.Xenon.app && typeof window.Xenon.app.restoreHub === 'function' && window.Xenon.app.restoreHub();");
                }
                _webView.EvaluateJavaScript("window.innerWidth + 'x' + window.innerHeight + '@' + window.devicePixelRatio", (info) =>
                {
                    Tizen.Log.Info(LogTag, $"Viewport: {info}");
                });
                return;
            }

            if (!string.IsNullOrEmpty(url) && !url.StartsWith("file://", StringComparison.OrdinalIgnoreCase))
            {
                if (Math.Abs(_activeZoom - 1.0f) > 0.01f) _webView.PageZoomFactor = _activeZoom;
                if (!_isPlayerMode) ApplyCursorRule(url);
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
                _cursorView.Position2D = new Position2D(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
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

            var baseStep = Math.Max(4, (int)Math.Round(BaseCursorStep * _dpiScale));
            var maxStep = Math.Max(baseStep + 4, (int)Math.Round(BaseMaxCursorStep * _dpiScale));
            var step = Math.Min(maxStep, baseStep + (int)Math.Round(_cursorStreak * _dpiScale));
            var edgePad = (int)Math.Round(8 * _dpiScale);
            _cursorX = Math.Max(edgePad, Math.Min(_screenW - edgePad, _cursorX + dirX * step));
            _cursorY = Math.Max(edgePad, Math.Min(_screenH - edgePad, _cursorY + dirY * step));

            // Use zero-allocation Position2D on rapid holds; smooth short glide on single taps.
            if (elapsedMs < 130)
            {
                if (_cursorAnim != null)
                {
                    _cursorAnim.Stop();
                    _cursorAnim.Dispose();
                    _cursorAnim = null;
                }
                _cursorView.Position2D = new Position2D(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
            }
            else
            {
                try
                {
                    if (_cursorAnim != null)
                    {
                        _cursorAnim.Stop();
                        _cursorAnim.Dispose();
                        _cursorAnim = null;
                    }
                    _cursorAnim = new Animation(45);
                    _cursorAnim.AnimateTo(
                        _cursorView,
                        "Position",
                        new Position(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY, 0),
                        0,
                        45,
                        new AlphaFunction(AlphaFunction.BuiltinFunctions.EaseOut)
                    );
                    _cursorAnim.Play();
                }
                catch
                {
                    _cursorView.Position2D = new Position2D(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
                }
            }

            var scrollEdge = (int)Math.Round(60 * _dpiScale);
            var scrollStep = (int)Math.Round(80 * _dpiScale);
            if (_cursorY >= _screenH - scrollEdge && dirY > 0) _webView.ScrollBy(0, scrollStep);
            if (_cursorY <= scrollEdge && dirY < 0) _webView.ScrollBy(0, -scrollStep);

            // Throttle hover JS eval so rapid D-pad holds stay silky smooth on TV CPUs.
            if ((nowTicks - _lastHoverEvalTicks) < TimeSpan.TicksPerMillisecond * 60) return;
            _lastHoverEvalTicks = nowTicks;

            var inv = CultureInfo.InvariantCulture;
            var rx = ((double)_cursorX / _screenW).ToString(inv);
            var ry = ((double)_cursorY / _screenH).ToString(inv);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var cx = Math.round({rx} * window.innerWidth);
                    var cy = Math.round({ry} * window.innerHeight);
                    var el = document.elementFromPoint(cx, cy);
                    if (!el) return;
                    el.dispatchEvent(new MouseEvent('mousemove', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                    el.dispatchEvent(new MouseEvent('mouseover', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                }})();
            ");
        }

        private void ClickAtCursor()
        {
            var inv = CultureInfo.InvariantCulture;
            var rx = ((double)_cursorX / _screenW).ToString(inv);
            var ry = ((double)_cursorY / _screenH).ToString(inv);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    var cx = Math.round({rx} * window.innerWidth);
                    var cy = Math.round({ry} * window.innerHeight);
                    var el = document.elementFromPoint(cx, cy);
                    if (!el) return;
                    el.dispatchEvent(new PointerEvent('pointerdown', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                    el.dispatchEvent(new MouseEvent('mousedown', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                    el.dispatchEvent(new PointerEvent('pointerup', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                    el.dispatchEvent(new MouseEvent('mouseup', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
                    if (typeof el.focus === 'function') el.focus();
                    if (typeof el.click === 'function') el.click();
                }})();
            ");
        }

        private void InjectColorKeyPopup(int seconds)
        {
            if (seconds <= 0) return;
            var ms = seconds * 1000;
            var invScale = (1.0 / Math.Max(0.25, _activeZoom)).ToString("0.###", CultureInfo.InvariantCulture);
            var itemsJs = _isPlayerMode
                ? (_playerEntries.Count > 1
                    ? "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#eab308','Next player'],['#3b82f6','Xenon+']]"
                    : "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#3b82f6','Xenon+']]")
                : "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#3b82f6','Launcher']]";
            _webView.EvaluateJavaScript($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-native-hint');
                    if (old) old.remove();
                    var bar = document.createElement('div');
                    bar.id = 'xenon-native-hint';
                    bar.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;display:flex;align-items:center;gap:1.1em;padding:0.65em 1.35em;border-radius:999px;background:rgba(15,23,30,0.92);border:1px solid rgba(255,255,255,0.16);color:#f2f5f7;font-family:system-ui,sans-serif;font-size:2vh;font-weight:600;z-index:2147483647;pointer-events:none;transition:opacity 250ms ease;';
                    var items = {itemsJs};
                    items.forEach(function(it) {{
                        var s = document.createElement('span');
                        s.style.cssText = 'display:inline-flex;align-items:center;gap:0.45em;white-space:nowrap;';
                        var d = document.createElement('span');
                        d.style.cssText = 'width:0.72em;height:0.72em;border-radius:50%;background:' + it[0] + ';display:inline-block;';
                        s.appendChild(d);
                        s.appendChild(document.createTextNode(it[1]));
                        bar.appendChild(s);
                    }});
                    document.body.appendChild(bar);
                    setTimeout(function() {{
                        bar.style.opacity = '0';
                        setTimeout(function() {{ bar.remove(); }}, 320);
                    }}, {ms});
                }})();
            ");
        }

        private void ShowToast(string text)
        {
            var safe = text.Replace("'", "\\'");
            var invScale = (1.0 / Math.Max(0.25, _activeZoom)).ToString("0.###", CultureInfo.InvariantCulture);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-native-toast');
                    if (old) old.remove();
                    var t = document.createElement('div');
                    t.id = 'xenon-native-toast';
                    t.textContent = '{safe}';
                    t.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;padding:0.62em 1.3em;border-radius:999px;background:#e6eef5;color:#0f171e;font-family:system-ui,sans-serif;font-size:1.95vh;font-weight:700;z-index:2147483647;pointer-events:none;';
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
                if (action == "yellow" && _isPlayerMode && _playerEntries.Count > 1) { SwitchNextPlayer(); return true; }
                if (action == "blue")
                {
                    if (_isPlayerMode) ReturnToHub();
                    else GoHome();
                    return true;
                }
                if (action == "back")
                {
                    if (_isPlayerMode)
                    {
                        ReturnToHub();
                        return true;
                    }
                    // Back navigates history or returns home without disabling the cursor.
                    if (_webView.CanGoBack()) _webView.GoBack();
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
