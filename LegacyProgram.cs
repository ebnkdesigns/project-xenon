using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;
using ElmSharp;
using Tizen.Applications;
using Tizen.WebView;

namespace ProjectXenon
{
    public class LegacyProgram : CoreUIApplication
    {
        private const string LogTag = "Xenon";

        private Window _window;
        private Background _bg;
        private WebView _webView;
        private Image _cursorView;
        private string _homeUrl;

        private const int BaseCursorSize = 32;
        private const int BaseCursorHotspotX = 5;
        private const int BaseCursorHotspotY = 4;
        private const int BaseCursorStep = 8;
        private const int BaseMaxCursorStep = 16;

        private bool _isExternalSite;
        private bool _isPlayerMode;
        private bool _pendingReturnToHub;
        private List<string[]> _playerEntries = new List<string[]>();
        private int _playerIdx;
        private bool _cursorEnabled;
        private double _activeZoom = 1.0;
        private int _hintSec = 10;
        private string _activeCursorMode = "off";

        private int _screenW = 1920;
        private int _screenH = 1080;
        private double _dpiScale = 1.0;
        private int _cursorSize = BaseCursorSize;
        private int _cursorHotspotX = BaseCursorHotspotX;
        private int _cursorHotspotY = BaseCursorHotspotY;
        private int _cursorX = 960;
        private int _cursorY = 540;
        private int _lastCursorDirX;
        private int _lastCursorDirY;
        private int _cursorStreak;
        private long _lastCursorMoveTicks;
        private long _lastHoverEvalTicks;

        private string _lastKeyName = "";
        private long _lastKeyTicks;

        protected override void OnCreate()
        {
            base.OnCreate();

            var resDir = Current.DirectoryInfo.Resource;
            var indexPath = System.IO.Path.Combine(resDir, "web", "index.html");
            if (!System.IO.File.Exists(indexPath))
            {
                resDir = Current.DirectoryInfo.SharedResource;
                indexPath = System.IO.Path.Combine(resDir, "web", "index.html");
            }
            _homeUrl = new Uri(indexPath).AbsoluteUri;

            _window = new Window("Xenon")
            {
                AutoDeletion = true
            };
            _window.AvailableRotations = DisplayRotation.Degree_0;
            _window.BackButtonPressed += (s, e) => HandleAction("back");
            _window.KeyDown += OnKeyDown;
            _window.Resized += OnWindowResized;

            _bg = new Background(_window)
            {
                Color = new Color(15, 23, 30)
            };
            _bg.SetWeight(1.0, 1.0);
            _window.AddResizeObject(_bg);
            _bg.Show();

            var sz = _window.ScreenSize;
            if (sz.Width > 0 && sz.Height > 0)
            {
                _screenW = sz.Width;
                _screenH = sz.Height;
            }

            _webView = new WebView(_window);
            var settings = _webView.GetSettings();
            settings.JavaScriptEnabled = true;
            settings.LoadImageAutomatically = true;
            settings.ForceZoom = true;

            _webView.SetWeight(1.0, 1.0);
            _window.AddResizeObject(_webView);
            _webView.AddJavaScriptMessageHandler("xenonBridge", OnBridgeMessage);
            _webView.UrlChanged += OnUrlChanged;
            _webView.LoadFinished += OnLoadFinished;
            _webView.KeyDown += OnKeyDown;
            _webView.Move(0, 0);
            _webView.Resize(_screenW, _screenH);
            _webView.Show();

            var cursorPath = System.IO.Path.Combine(resDir, "web", "assets", "cursor-legacy.png");
            _cursorView = new Image(_window)
            {
                PassEvents = true
            };
            _cursorView.Load(cursorPath);
            ApplyCursorScale();
            _cursorView.Hide();

            _window.Show();
            _webView.SetFocus(true);
            GoHome();
        }

        protected override void OnTerminate()
        {
            base.OnTerminate();
            Chromium.Shutdown();
        }

        private void ApplyCursorScale()
        {
            _dpiScale = Math.Max(0.5, Math.Min(2.5, _screenH / 1080.0));
            _cursorSize = Math.Max(14, (int)Math.Round(BaseCursorSize * _dpiScale));
            _cursorHotspotX = (int)Math.Round(BaseCursorHotspotX * _dpiScale);
            _cursorHotspotY = (int)Math.Round(BaseCursorHotspotY * _dpiScale);
            if (_cursorView != null)
            {
                _cursorView.Resize(_cursorSize, _cursorSize);
                _cursorView.Move(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
            }
            Tizen.Log.Info(LogTag, $"Legacy screen {_screenW}x{_screenH} dpiScale={_dpiScale:F2} cursor={_cursorSize}px");
        }

        private void OnWindowResized(object sender, EventArgs e)
        {
            var g = _window.Geometry;
            if (g.Width <= 0 || g.Height <= 0) return;
            _screenW = g.Width;
            _screenH = g.Height;
            _cursorX = Math.Max(16, Math.Min(_screenW - 16, _cursorX));
            _cursorY = Math.Max(16, Math.Min(_screenH - 16, _cursorY));
            if (_webView != null)
            {
                _webView.Resize(_screenW, _screenH);
            }
            ApplyCursorScale();
        }

        private void GoHome()
        {
            _isExternalSite = false;
            _isPlayerMode = false;
            _pendingReturnToHub = false;
            _playerEntries.Clear();
            _playerIdx = 0;
            _activeZoom = 1.0;
            _activeCursorMode = "off";
            SetCursorEnabled(false, false);
            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(_homeUrl);
            _webView.SetFocus(true);
        }

        private void ReturnToHub()
        {
            _isExternalSite = false;
            _isPlayerMode = false;
            _pendingReturnToHub = true;
            _playerEntries.Clear();
            _playerIdx = 0;
            _activeZoom = 1.0;
            _activeCursorMode = "off";
            SetCursorEnabled(false, false);
            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(_homeUrl);
            _webView.SetFocus(true);
        }

        private void OpenPlayer(string url, List<string[]> players, int playerIdx, int hintSec)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _isPlayerMode = true;
            _pendingReturnToHub = false;
            _playerEntries = players ?? new List<string[]>();
            _playerIdx = _playerEntries.Count > 0 ? Math.Max(0, Math.Min(_playerEntries.Count - 1, playerIdx)) : 0;
            _activeZoom = 1.0;
            _hintSec = Math.Max(0, Math.Min(30, hintSec));
            _activeCursorMode = "on";
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;

            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(url);
            _webView.SetFocus(true);
            SetCursorEnabled(true, false);
        }

        private void SwitchNextPlayer()
        {
            if (!_isPlayerMode || _playerEntries.Count < 2) return;
            _playerIdx = (_playerIdx + 1) % _playerEntries.Count;
            var next = _playerEntries[_playerIdx];
            if (next == null || next.Length < 2 || string.IsNullOrWhiteSpace(next[1])) return;
            _webView.LoadUrl(next[1]);
            _webView.SetFocus(true);
            ShowToast(string.IsNullOrWhiteSpace(next[0]) ? "Next player" : next[0]);
        }

        private static List<string[]> ExtractPlayers(string json)
        {
            var list = new List<string[]>();
            var matches = Regex.Matches(json, "\\{\\s*\"name\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"\\s*,\\s*\"url\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"\\s*\\}");
            foreach (Match m in matches)
            {
                list.Add(new[] { Regex.Unescape(m.Groups[1].Value), Regex.Unescape(m.Groups[2].Value) });
            }
            return list;
        }

        private void OpenExternalSite(string url, double zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _isPlayerMode = false;
            _pendingReturnToHub = false;
            _playerEntries.Clear();
            _activeZoom = zoom > 0.2 ? zoom : 1.0;
            _hintSec = Math.Max(0, Math.Min(30, hintSec));
            _activeCursorMode = string.IsNullOrWhiteSpace(cursorMode) ? "off" : cursorMode;
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;

            _webView.SetScale(_activeZoom, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(url);
            _webView.SetFocus(true);
            ApplyCursorRule(url);
        }

        private static string ExtractJsonString(string json, string key)
        {
            var m = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"");
            if (!m.Success) return null;
            return Regex.Unescape(m.Groups[1].Value);
        }

        private static double ExtractJsonDouble(string json, string key, double fallback)
        {
            var m = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?)");
            if (!m.Success) return fallback;
            double v;
            return double.TryParse(m.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : fallback;
        }

        private void OnBridgeMessage(JavaScriptMessage message)
        {
            var raw = message != null ? message.GetBodyAsString() : null;
            if (string.IsNullOrWhiteSpace(raw)) return;

            try
            {
                var action = ExtractJsonString(raw, "action");
                if (action == "openSite")
                {
                    var url = ExtractJsonString(raw, "url");
                    var zoom = ExtractJsonDouble(raw, "zoom", 1.0);
                    var hintSec = (int)Math.Round(ExtractJsonDouble(raw, "hintSec", 10));
                    var cursorMode = ExtractJsonString(raw, "cursorMode") ?? "off";
                    OpenExternalSite(url, zoom, hintSec, cursorMode);
                }
                else if (action == "openPlayer")
                {
                    var url = ExtractJsonString(raw, "url");
                    var players = ExtractPlayers(raw);
                    var idx = (int)Math.Round(ExtractJsonDouble(raw, "playerIdx", 0));
                    var hintSec = (int)Math.Round(ExtractJsonDouble(raw, "hintSec", 10));
                    OpenPlayer(url, players, idx, hintSec);
                }
                else if (action == "goHome")
                {
                    GoHome();
                }
                else if (action == "toggleCursor")
                {
                    SetCursorEnabled(!_cursorEnabled, true);
                }
                else if (action == "exit")
                {
                    Exit();
                }
            }
            catch (Exception ex)
            {
                Tizen.Log.Warn(LogTag, $"Bridge parse error: {ex.Message}");
            }
        }

        private void OnUrlChanged(object sender, SmartCallbackArgs e)
        {
            if (!_isExternalSite || _isPlayerMode) return;
            ApplyCursorRule(_webView.Url);
        }

        private void OnLoadFinished(object sender, EventArgs e)
        {
            _webView.SetFocus(true);

            var url = _webView.Url;
            if (!_isExternalSite)
            {
                _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
                if (_pendingReturnToHub)
                {
                    _pendingReturnToHub = false;
                    _webView.Eval("window.Xenon && window.Xenon.app && typeof window.Xenon.app.restoreHub === 'function' && window.Xenon.app.restoreHub();");
                }
                return;
            }

            if (!string.IsNullOrEmpty(url) && !url.StartsWith("file://", StringComparison.OrdinalIgnoreCase))
            {
                if (Math.Abs(_activeZoom - 1.0) > 0.01)
                {
                    _webView.SetScale(_activeZoom, new Point { X = 0, Y = 0 });
                }
                if (!_isPlayerMode) ApplyCursorRule(url);
                InjectColorKeyPopup(_hintSec);
            }
        }

        private void ApplyCursorRule(string url)
        {
            if (_activeCursorMode == "on")
            {
                SetCursorEnabled(true, false);
                return;
            }
            if (_activeCursorMode == "outside-tv" && !string.IsNullOrEmpty(url))
            {
                var onTvPath = false;
                try
                {
                    var path = new Uri(url).AbsolutePath.ToLowerInvariant();
                    onTvPath = path == "/tv" || path.StartsWith("/tv/");
                }
                catch
                {
                    onTvPath = url.ToLowerInvariant().Contains("/tv");
                }
                SetCursorEnabled(!onTvPath, false);
                return;
            }
            SetCursorEnabled(false, false);
        }

        private void SetCursorEnabled(bool enabled, bool showToast)
        {
            _cursorEnabled = enabled;
            _cursorStreak = 0;
            _lastCursorDirX = 0;
            _lastCursorDirY = 0;
            if (enabled)
            {
                _cursorX = Math.Max(16, Math.Min(_screenW - 16, _cursorX));
                _cursorY = Math.Max(16, Math.Min(_screenH - 16, _cursorY));
                _cursorView.Move(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);
                _cursorView.Show();
                _cursorView.RaiseTop();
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

            _cursorView.Move(_cursorX - _cursorHotspotX, _cursorY - _cursorHotspotY);

            var scrollEdge = (int)Math.Round(60 * _dpiScale);
            var scrollStep = (int)Math.Round(80 * _dpiScale);
            if (_cursorY >= _screenH - scrollEdge && dirY > 0) _webView.ScrollBy(new Point { X = 0, Y = scrollStep });
            if (_cursorY <= scrollEdge && dirY < 0) _webView.ScrollBy(new Point { X = 0, Y = -scrollStep });

            if ((nowTicks - _lastHoverEvalTicks) < TimeSpan.TicksPerMillisecond * 60) return;
            _lastHoverEvalTicks = nowTicks;

            var inv = CultureInfo.InvariantCulture;
            var rx = ((double)_cursorX / _screenW).ToString(inv);
            var ry = ((double)_cursorY / _screenH).ToString(inv);
            _webView.Eval($@"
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
            _webView.Eval($@"
                (function() {{
                    var cx = Math.round({rx} * window.innerWidth);
                    var cy = Math.round({ry} * window.innerHeight);
                    var el = document.elementFromPoint(cx, cy);
                    if (!el) return;
                    el.dispatchEvent(new MouseEvent('mousedown', {{ bubbles: true, cancelable: true, clientX: cx, clientY: cy }}));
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
            _webView.Eval($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-native-hint');
                    if (old) old.remove();
                    var bar = document.createElement('div');
                    bar.id = 'xenon-native-hint';
                    bar.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;display:flex;align-items:center;padding:0.65em 1.35em;border-radius:999px;background:rgba(15,23,30,0.92);border:1px solid rgba(255,255,255,0.16);color:#f2f5f7;font-family:system-ui,sans-serif;font-size:2vh;font-weight:600;z-index:2147483647;pointer-events:none;transition:opacity 250ms ease;';
                    var items = {itemsJs};
                    items.forEach(function(it, idx) {{
                        var s = document.createElement('span');
                        s.style.cssText = 'display:inline-flex;align-items:center;white-space:nowrap;' + (idx > 0 ? 'margin-left:1.1em;' : '');
                        var d = document.createElement('span');
                        d.style.cssText = 'width:0.72em;height:0.72em;border-radius:50%;background:' + it[0] + ';display:inline-block;margin-right:0.45em;';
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
            _webView.Eval($@"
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

        private static string MapRemoteAction(string name)
        {
            if (name == "Left" || name == "ArrowLeft") return "left";
            if (name == "Right" || name == "ArrowRight") return "right";
            if (name == "Up" || name == "ArrowUp") return "up";
            if (name == "Down" || name == "ArrowDown") return "down";
            if (name == "Return" || name == "Select" || name == "KP_Enter" || name == "XF86Select" || name == "Enter") return "enter";
            if (name == "XF86Back" || name == "Escape" || name == "Back") return "back";
            if (name == "XF86Red" || name == "ColorF0Red" || name == "Red") return "red";
            if (name == "XF86Green" || name == "ColorF1Green" || name == "Green") return "green";
            if (name == "XF86Yellow" || name == "ColorF2Yellow" || name == "Yellow") return "yellow";
            if (name == "XF86Blue" || name == "ColorF3Blue" || name == "Blue") return "blue";
            if (name == "XF86AudioPlay" || name == "XF86AudioPause" || name == "XF86AudioPlayPause" || name == "XF86PlayPause") return "playpause";
            if (name == "XF86AudioStop") return "stop";
            if (name == "XF86AudioRewind" || name == "XF86AudioPrev") return "rewind";
            if (name == "XF86AudioForward" || name == "XF86AudioNext") return "ff";
            if (name == "XF86Info" || name == "Info") return "info";
            return null;
        }

        private bool HandleAction(string action)
        {
            if (string.IsNullOrEmpty(action)) return false;

            if (_isExternalSite)
            {
                if (action == "red") { _webView.Reload(); ShowToast("Refreshed"); return true; }
                if (action == "green") { SetCursorEnabled(!_cursorEnabled, true); return true; }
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

            _webView.Eval(
                $"window.Xenon && window.Xenon.app && typeof window.Xenon.app.handleNativeAction === 'function' && window.Xenon.app.handleNativeAction('{action}');"
            );

            return action == "back" || action == "red" || action == "green" || action == "yellow" || action == "blue"
                || action == "playpause" || action == "stop" || action == "rewind" || action == "ff" || action == "info";
        }

        private void OnKeyDown(object sender, EvasKeyEventArgs e)
        {
            var name = e != null ? e.KeyName : "";
            if (string.IsNullOrEmpty(name)) return;

            var nowTicks = DateTime.UtcNow.Ticks;
            if (name == _lastKeyName && (nowTicks - _lastKeyTicks) < TimeSpan.TicksPerMillisecond * 40) return;
            _lastKeyName = name;
            _lastKeyTicks = nowTicks;

            var action = MapRemoteAction(name);
            Tizen.Log.Info(LogTag, $"Legacy key name='{name}' action='{action}' external={_isExternalSite}");
            if (action != null && HandleAction(action))
            {
                e.Flags |= EvasEventFlag.OnHold;
            }
        }

        static void Main(string[] args)
        {
            Elementary.Initialize();
            Elementary.ThemeOverlay();
            Chromium.Initialize();
            var app = new LegacyProgram();
            app.Run(args);
        }
    }
}
