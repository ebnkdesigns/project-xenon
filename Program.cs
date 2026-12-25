using System;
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
        private WebView _webView;
        private View _cursorView;
        private string _homeUrl;

        private bool _isExternalSite;
        private bool _cursorEnabled;
        private float _activeZoom = 1.0f;
        private int _hintSec = 10;
        private string _activeCursorMode = "off";

        private int _cursorX = 960;
        private int _cursorY = 540;
        private const int CursorStep = 34;
        private const int ScreenW = 1920;
        private const int ScreenH = 1080;

        protected override void OnCreate()
        {
            base.OnCreate();

            var resDir = Current.DirectoryInfo.Resource;
            var indexPath = System.IO.Path.Combine(resDir, "web", "index.html");
            _homeUrl = "file://" + indexPath;

            var window = Window.Default;
            window.BackgroundColor = Color.Black;
            window.KeyEvent += OnWindowKeyEvent;

            _webView = new WebView
            {
                WidthResizePolicy = ResizePolicyType.FillToParent,
                HeightResizePolicy = ResizePolicyType.FillToParent,
                EnableJavaScript = true,
                LoadImagesAutomatically = true,
                MouseEventsEnabled = true,
                KeyEventsEnabled = true,
                VideoHoleEnabled = true,
                CursorEnabledByClient = false,
                Focusable = true
            };

            _webView.AddJavaScriptMessageHandler("xenonBridge", OnBridgeMessage);
            _webView.UrlChanged += OnUrlChanged;
            _webView.PageLoadFinished += OnPageLoadFinished;

            window.Add(_webView);

            _cursorView = new View
            {
                Size2D = new Size2D(28, 28),
                Position2D = new Position2D(_cursorX - 14, _cursorY - 14),
                CornerRadius = 14f,
                BackgroundColor = new Color(0.36f, 0.92f, 0.88f, 0.92f),
                BorderlineWidth = 3f,
                BorderlineColor = new Color(0.01f, 0.13f, 0.14f, 1.0f),
                Sensitive = false
            };
            _cursorView.Hide();
            window.Add(_cursorView);

            GoHome();
        }

        private void GoHome()
        {
            _isExternalSite = false;
            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
        }

        private void OpenExternalSite(string url, float zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            _isExternalSite = true;
            _activeZoom = zoom > 0.2f ? zoom : 1.0f;
            _hintSec = Math.Max(0, Math.Min(30, hintSec));
            _activeCursorMode = string.IsNullOrWhiteSpace(cursorMode) ? "off" : cursorMode;

            _webView.PageZoomFactor = _activeZoom;
            _webView.LoadUrl(url);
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
            catch
            {
                // Ignore malformed messages
            }
        }

        private void OnUrlChanged(object sender, WebViewUrlChangedEventArgs e)
        {
            if (!_isExternalSite) return;
            ApplyCursorRule(_webView.Url);
        }

        private void OnPageLoadFinished(object sender, WebViewPageLoadEventArgs e)
        {
            if (!_isExternalSite) return;

            var url = !string.IsNullOrEmpty(e?.PageUrl) ? e.PageUrl : _webView.Url;
            if (!string.IsNullOrEmpty(url) && !url.StartsWith("file://", StringComparison.OrdinalIgnoreCase))
            {
                if (_activeZoom != 1.0f) _webView.PageZoomFactor = _activeZoom;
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
            if (enabled)
            {
                _cursorX = Math.Max(16, Math.Min(ScreenW - 16, _cursorX));
                _cursorY = Math.Max(16, Math.Min(ScreenH - 16, _cursorY));
                _cursorView.Position2D = new Position2D(_cursorX - 14, _cursorY - 14);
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

        private void MoveCursor(int dx, int dy)
        {
            _cursorX = Math.Max(8, Math.Min(ScreenW - 8, _cursorX + dx));
            _cursorY = Math.Max(8, Math.Min(ScreenH - 8, _cursorY + dy));
            _cursorView.Position2D = new Position2D(_cursorX - 14, _cursorY - 14);

            if (_cursorY >= ScreenH - 60 && dy > 0) _webView.ScrollBy(0, 140);
            if (_cursorY <= 60 && dy < 0) _webView.ScrollBy(0, -140);

            var cssX = (int)Math.Round(_cursorX / _activeZoom);
            var cssY = (int)Math.Round(_cursorY / _activeZoom);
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
            var cssX = (int)Math.Round(_cursorX / _activeZoom);
            var cssY = (int)Math.Round(_cursorY / _activeZoom);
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

        private void OnWindowKeyEvent(object sender, Window.KeyEventArgs e)
        {
            if (e.Key.State != Key.StateType.Down) return;

            var name = e.Key.KeyPressedName ?? "";
            var code = e.Key.KeyCode;

            bool isRed = name == "XF86Red" || name == "ColorF0Red" || code == 403;
            bool isGreen = name == "XF86Green" || name == "ColorF1Green" || code == 404;
            bool isBlue = name == "XF86Blue" || name == "ColorF3Blue" || code == 406;
            bool isBack = name == "XF86Back" || name == "Escape" || code == 10009;

            if (_isExternalSite)
            {
                if (isRed) { _webView.ReloadWithoutCache(); ShowToast("Refreshed"); return; }
                if (isGreen) { SetCursorEnabled(!_cursorEnabled, showToast: true); return; }
                if (isBlue) { GoHome(); return; }
                if (isBack)
                {
                    if (_cursorEnabled) SetCursorEnabled(false, showToast: true);
                    else if (_webView.CanGoBack()) _webView.GoBack();
                    else GoHome();
                    return;
                }

                if (_cursorEnabled)
                {
                    if (name == "Left") { MoveCursor(-CursorStep, 0); return; }
                    if (name == "Right") { MoveCursor(CursorStep, 0); return; }
                    if (name == "Up") { MoveCursor(0, -CursorStep); return; }
                    if (name == "Down") { MoveCursor(0, CursorStep); return; }
                    if (name == "Return" || name == "Select") { ClickAtCursor(); return; }
                }
            }
        }

        static void Main(string[] args)
        {
            var app = new Program();
            app.Run(args);
        }
    }
}
