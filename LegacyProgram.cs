using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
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
        private bool _overlayOpen;
        private bool _pendingReturnToHub;
        private bool _autoFallback = true;
        private string _playerTitle = "";
        private string _playerSubtitle = "";
        private string _playerErrorMsg = "";
        private List<string[]> _playerEntries = new List<string[]>();
        private HashSet<int> _failedPlayers = new HashSet<int>();
        private int _playerIdx;
        private List<string[]> _nextPlayerEntries = new List<string[]>();
        private string _nextSubtitle = "";
        private int _nextSeason;
        private int _nextEpisode;
        private bool _advancedToNext;
        private int _activeSeason;
        private int _activeEpisode;
        private string _activePlayerName = "";
        private string _lastAttemptedUrl = "";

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
        private long _lastBackTicks;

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
            _window.BackButtonPressed += OnBackButtonPressed;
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
            _webView.LoadError += OnLoadError;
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

        private void ResetPlayerState()
        {
            _isPlayerMode = false;
            _overlayOpen = false;
            _playerErrorMsg = "";
            _playerEntries.Clear();
            _failedPlayers.Clear();
            _nextPlayerEntries.Clear();
            _nextSubtitle = "";
            _nextSeason = 0;
            _nextEpisode = 0;
            _playerIdx = 0;
            _advancedToNext = false;
            _activeSeason = 0;
            _activeEpisode = 0;
            _activePlayerName = "";
            _lastAttemptedUrl = "";
        }

        private void GoHome()
        {
            _isExternalSite = false;
            _pendingReturnToHub = false;
            ResetPlayerState();
            _activeZoom = 1.0;
            _activeCursorMode = "off";
            SetCursorEnabled(false, false);
            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(_homeUrl);
            _webView.SetFocus(true);
        }

        private void ReturnToHub()
        {
            var season = _activeSeason;
            var episode = _activeEpisode;
            var provider = _activePlayerName;
            var didAdvance = _advancedToNext;

            _isExternalSite = false;
            _pendingReturnToHub = true;
            ResetPlayerState();

            _activeSeason = didAdvance ? season : 0;
            _activeEpisode = didAdvance ? episode : 0;
            _activePlayerName = provider;

            _activeZoom = 1.0;
            _activeCursorMode = "off";
            SetCursorEnabled(false, false);
            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(_homeUrl);
            _webView.SetFocus(true);
        }

        private static string SafeUnescape(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "";
            try { return Regex.Unescape(raw); }
            catch { return raw.Replace("\\\"", "\"").Replace("\\/", "/").Replace("\\\\", "\\"); }
        }

        private static string ExtractJsonString(string json, string key)
        {
            var m = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"");
            return m.Success ? SafeUnescape(m.Groups[1].Value) : null;
        }

        private static double ExtractJsonDouble(string json, string key, double fallback)
        {
            var m = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?)");
            if (!m.Success) return fallback;
            double v;
            return double.TryParse(m.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : fallback;
        }

        private static bool ExtractJsonBool(string json, string key, bool fallback)
        {
            var m = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*(true|false)");
            if (!m.Success) return fallback;
            return m.Groups[1].Value == "true";
        }

        private static List<string[]> ExtractPlayersArray(string json, string arrayKey)
        {
            var list = new List<string[]>();
            var arrMatch = Regex.Match(json, $"\"{Regex.Escape(arrayKey)}\"\\s*:\\s*\\[(.*?)\\]", RegexOptions.Singleline);
            if (!arrMatch.Success) return list;
            var matches = Regex.Matches(arrMatch.Groups[1].Value, "\\{\\s*\"name\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"\\s*,\\s*\"url\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"\\s*\\}");
            foreach (Match m in matches)
            {
                list.Add(new[] { SafeUnescape(m.Groups[1].Value), SafeUnescape(m.Groups[2].Value) });
            }
            return list;
        }

        private static string JsQuote(string s)
        {
            if (s == null) return "''";
            var sb = new StringBuilder("'");
            for (int i = 0; i < s.Length; i++)
            {
                var c = s[i];
                if (c == '\\') sb.Append("\\\\");
                else if (c == '\'') sb.Append("\\'");
                else if (c == '\n') sb.Append("\\n");
                else if (c == '\r') sb.Append("\\r");
                else sb.Append(c);
            }
            sb.Append("'");
            return sb.ToString();
        }

        private void OpenPlayer(string raw)
        {
            var url = ExtractJsonString(raw, "url");
            if (string.IsNullOrWhiteSpace(url)) return;

            ResetPlayerState();
            _isExternalSite = true;
            _isPlayerMode = true;
            _pendingReturnToHub = false;
            _playerTitle = ExtractJsonString(raw, "title") ?? "Xenon+";
            _playerSubtitle = ExtractJsonString(raw, "subtitle") ?? "";
            _playerEntries = ExtractPlayersArray(raw, "players");
            var idx = (int)Math.Round(ExtractJsonDouble(raw, "playerIdx", 0));
            _playerIdx = _playerEntries.Count > 0 ? Math.Max(0, Math.Min(_playerEntries.Count - 1, idx)) : 0;
            _activePlayerName = _playerEntries.Count > 0 ? _playerEntries[_playerIdx][0] : "";
            _autoFallback = ExtractJsonBool(raw, "autoFallback", true);
            _nextPlayerEntries = ExtractPlayersArray(raw, "nextPlayers");
            _nextSubtitle = ExtractJsonString(raw, "nextSubtitle") ?? "";
            _nextSeason = (int)Math.Round(ExtractJsonDouble(raw, "nextSeason", 0));
            _nextEpisode = (int)Math.Round(ExtractJsonDouble(raw, "nextEpisode", 0));
            _activeZoom = 1.0;
            _hintSec = Math.Max(0, Math.Min(30, (int)Math.Round(ExtractJsonDouble(raw, "hintSec", 10))));
            _activeCursorMode = "on";
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;
            _lastAttemptedUrl = url;

            _webView.SetScale(1.0, new Point { X = 0, Y = 0 });
            _webView.LoadUrl(url);
            _webView.SetFocus(true);
            SetCursorEnabled(true, false);
        }

        private void SwitchToPlayerIndex(int idx)
        {
            if (!_isPlayerMode || idx < 0 || idx >= _playerEntries.Count) return;
            var target = _playerEntries[idx];
            if (target == null || target.Length < 2 || string.IsNullOrWhiteSpace(target[1])) return;
            _playerIdx = idx;
            _activePlayerName = target[0] ?? "";
            _playerErrorMsg = "";
            _overlayOpen = false;
            _lastAttemptedUrl = target[1];
            _webView.LoadUrl(target[1]);
            _webView.SetFocus(true);
            ShowToast(string.IsNullOrWhiteSpace(_activePlayerName) ? "Switching player" : _activePlayerName);
        }

        private void PlayNextEpisode()
        {
            if (!_isPlayerMode || _nextPlayerEntries.Count == 0) return;
            _playerEntries = new List<string[]>(_nextPlayerEntries);
            _nextPlayerEntries.Clear();
            _failedPlayers.Clear();
            _playerSubtitle = _nextSubtitle;
            _activeSeason = _nextSeason;
            _activeEpisode = _nextEpisode;
            _advancedToNext = true;
            _nextSubtitle = "";
            _nextSeason = 0;
            _nextEpisode = 0;
            _playerErrorMsg = "";
            _overlayOpen = false;
            _playerIdx = Math.Max(0, Math.Min(_playerEntries.Count - 1, _playerIdx));
            var target = _playerEntries[_playerIdx];
            if (target == null || target.Length < 2 || string.IsNullOrWhiteSpace(target[1])) return;
            _activePlayerName = target[0] ?? "";
            _lastAttemptedUrl = target[1];
            _webView.LoadUrl(target[1]);
            _webView.SetFocus(true);
            ShowToast(string.IsNullOrEmpty(_playerSubtitle) ? "Next episode" : _playerSubtitle);
        }

        private void HandlePlayerFailure(string reason)
        {
            if (!_isPlayerMode) return;
            _failedPlayers.Add(_playerIdx);
            var failedName = string.IsNullOrWhiteSpace(_activePlayerName) ? "Current player" : _activePlayerName;
            _playerErrorMsg = string.IsNullOrWhiteSpace(reason)
                ? $"{failedName} couldn't load this title."
                : $"{failedName}: {reason}";

            if (_autoFallback && _playerEntries.Count > 1)
            {
                for (int i = 0; i < _playerEntries.Count; i++)
                {
                    if (!_failedPlayers.Contains(i))
                    {
                        var nextName = _playerEntries[i][0] ?? "Next player";
                        ShowToast($"{failedName} unavailable — trying {nextName}");
                        SwitchToPlayerIndex(i);
                        return;
                    }
                }
            }

            _overlayOpen = true;
            InjectPlayerOverlay(true);
        }

        private void OpenExternalSite(string url, double zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            ResetPlayerState();
            _isExternalSite = true;
            _pendingReturnToHub = false;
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
                    OpenPlayer(raw);
                }
                else if (action == "switchPlayer")
                {
                    SwitchToPlayerIndex((int)Math.Round(ExtractJsonDouble(raw, "playerIdx", 0)));
                }
                else if (action == "retryPlayer")
                {
                    _failedPlayers.Remove(_playerIdx);
                    _playerErrorMsg = "";
                    _overlayOpen = false;
                    _webView.Reload();
                }
                else if (action == "nextEpisode")
                {
                    PlayNextEpisode();
                }
                else if (action == "closeOverlay")
                {
                    ClosePlayerOverlay();
                }
                else if (action == "playerProbe")
                {
                    if (ExtractJsonString(raw, "status") == "missing")
                    {
                        HandlePlayerFailure(ExtractJsonString(raw, "reason") ?? "Content not found on this player.");
                    }
                }
                else if (action == "goHome")
                {
                    GoHome();
                }
                else if (action == "returnToHub")
                {
                    ReturnToHub();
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

        private void OnLoadError(object sender, SmartCallbackLoadErrorArgs e)
        {
            if (!_isPlayerMode) return;
            if (e != null && e.Cancellation) return;
            Tizen.Log.Warn(LogTag, $"Legacy LoadError on {_lastAttemptedUrl}");
            HandlePlayerFailure("Page failed to load.");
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
                    var payload = "null";
                    if (_activeSeason > 0 || !string.IsNullOrEmpty(_activePlayerName))
                    {
                        payload = "{season:" + (_activeSeason > 0 ? _activeSeason.ToString() : "null")
                            + ",episode:" + (_activeEpisode > 0 ? _activeEpisode.ToString() : "null")
                            + ",lastProvider:" + (string.IsNullOrEmpty(_activePlayerName) ? "null" : JsQuote(_activePlayerName)) + "}";
                    }
                    _activeSeason = 0;
                    _activeEpisode = 0;
                    _activePlayerName = "";
                    _webView.Eval("window.Xenon && window.Xenon.app && typeof window.Xenon.app.restoreHub === 'function' && window.Xenon.app.restoreHub(" + payload + ");");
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
                if (_isPlayerMode) InjectAvailabilityProbe();
            }
        }

        private void InjectAvailabilityProbe()
        {
            _webView.Eval(@"
                (function() {
                    if (window.__xenonProbeTimer) clearTimeout(window.__xenonProbeTimer);
                    window.__xenonProbeTimer = setTimeout(function() {
                        try {
                            if (!document.body) return;
                            if (document.querySelector('video, iframe, canvas, embed, object')) return;
                            var text = (document.body.innerText || '').trim().toLowerCase();
                            var title = (document.title || '').trim().toLowerCase();
                            if (text.length === 0) {
                                if (window.xenonBridge && window.xenonBridge.postMessage) {
                                    window.xenonBridge.postMessage(JSON.stringify({ action: 'playerProbe', status: 'missing', reason: 'Blank page returned' }));
                                }
                                return;
                            }
                            if (text.length < 900) {
                                var patterns = [
                                    '404', 'page not found', 'media not found', 'video not found',
                                    'no sources found', 'video unavailable', 'content unavailable',
                                    'this video is unavailable', 'content removed', 'error loading video',
                                    'couldn\'t find', 'not available on this server'
                                ];
                                for (var i = 0; i < patterns.length; i++) {
                                    if (text.indexOf(patterns[i]) !== -1 || title.indexOf(patterns[i]) !== -1) {
                                        if (window.xenonBridge && window.xenonBridge.postMessage) {
                                            window.xenonBridge.postMessage(JSON.stringify({ action: 'playerProbe', status: 'missing', reason: 'Title appears unavailable on this player' }));
                                        }
                                        return;
                                    }
                                }
                            }
                        } catch (e) {}
                    }, 3000);
                })();
            ");
        }

        private void TogglePlayerOverlay()
        {
            if (!_isPlayerMode) return;
            if (_overlayOpen) ClosePlayerOverlay();
            else
            {
                _overlayOpen = true;
                InjectPlayerOverlay(false);
            }
        }

        private void ClosePlayerOverlay()
        {
            _overlayOpen = false;
            _webView.Eval("(function(){var el=document.getElementById('xenon-player-overlay');if(el)el.remove();})();");
        }

        private void InjectPlayerOverlay(bool isErrorState)
        {
            var sbPlayers = new StringBuilder("[");
            for (int i = 0; i < _playerEntries.Count; i++)
            {
                if (i > 0) sbPlayers.Append(",");
                sbPlayers.Append("{name:").Append(JsQuote(_playerEntries[i][0])).Append("}");
            }
            sbPlayers.Append("]");

            var sbFailed = new StringBuilder("[");
            var first = true;
            foreach (var f in _failedPlayers)
            {
                if (!first) sbFailed.Append(",");
                sbFailed.Append(f);
                first = false;
            }
            sbFailed.Append("]");

            var hasNext = _nextPlayerEntries.Count > 0 ? "true" : "false";
            var cursorLabel = _cursorEnabled ? "Cursor: ON" : "Cursor: OFF";
            var errText = isErrorState ? (_playerErrorMsg ?? "Player failed to load.") : "";

            _webView.Eval($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-player-overlay');
                    if (old) old.remove();
                    var players = {sbPlayers};
                    var failed = {sbFailed};
                    var activeIdx = {_playerIdx};
                    var hasNext = {hasNext};
                    var errMsg = {JsQuote(errText)};

                    var wrap = document.createElement('div');
                    wrap.id = 'xenon-player-overlay';
                    wrap.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(3,12,24,0.86);display:flex;align-items:center;justify-content:center;z-index:2147483646;font-family:""Google Sans Flex"",system-ui,sans-serif;color:#f4ffff;padding:3vh;';

                    var card = document.createElement('div');
                    card.style.cssText = 'width:46rem;max-width:90vw;background:linear-gradient(155deg,#082030 0%,#0b2f3f 100%);border:1px solid rgba(255,255,255,0.18);border-radius:1.4rem;padding:1.6rem 1.8rem;display:flex;flex-direction:column;';

                    var head = document.createElement('div');
                    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;';
                    var titleBox = document.createElement('div');
                    var h = document.createElement('div');
                    h.textContent = {JsQuote(_playerTitle)};
                    h.style.cssText = 'font-size:1.7rem;font-weight:800;line-height:1.1;';
                    titleBox.appendChild(h);
                    var sub = {JsQuote(_playerSubtitle)};
                    if (sub) {{
                        var s = document.createElement('div');
                        s.textContent = sub;
                        s.style.cssText = 'font-size:1rem;color:#9ecbd0;margin-top:0.25rem;font-weight:600;';
                        titleBox.appendChild(s);
                    }}
                    head.appendChild(titleBox);

                    var closeBtn = document.createElement('button');
                    closeBtn.setAttribute('data-xp-btn', '1');
                    closeBtn.textContent = 'Close';
                    closeBtn.style.cssText = 'padding:0.55rem 1.1rem;border-radius:999px;border:1px solid rgba(255,255,255,0.2);background:#173d50;color:#fff;font-size:0.95rem;font-weight:700;cursor:pointer;outline:none;';
                    closeBtn.onclick = function() {{ window.xenonBridge.postMessage(JSON.stringify({{ action: 'closeOverlay' }})); }};
                    head.appendChild(closeBtn);
                    card.appendChild(head);

                    if (errMsg) {{
                        var banner = document.createElement('div');
                        banner.textContent = errMsg;
                        banner.style.cssText = 'padding:0.75rem 1rem;border-radius:0.85rem;background:rgba(180,35,45,0.34);border:1px solid rgba(255,140,145,0.4);color:#ffdada;font-size:0.98rem;font-weight:600;margin-bottom:0.9rem;';
                        card.appendChild(banner);
                    }}

                    if (players.length > 0) {{
                        var plLbl = document.createElement('div');
                        plLbl.textContent = 'Players';
                        plLbl.style.cssText = 'font-size:0.85rem;font-weight:700;color:#7eece3;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:0.5rem;';
                        card.appendChild(plLbl);

                        var pRow = document.createElement('div');
                        pRow.style.cssText = 'display:flex;flex-wrap:wrap;margin-bottom:0.9rem;';
                        players.forEach(function(p, idx) {{
                            var isFailed = failed.indexOf(idx) !== -1;
                            var isActive = idx === activeIdx;
                            var b = document.createElement('button');
                            b.setAttribute('data-xp-btn', '1');
                            b.textContent = p.name + (isFailed ? ' (failed)' : '');
                            b.style.cssText = 'margin:0 0.55rem 0.55rem 0;padding:0.65rem 1.2rem;border-radius:999px;border:1.5px solid ' + (isActive ? 'rgba(126,246,234,0.85)' : 'rgba(255,255,255,0.16)') + ';background:' + (isActive ? '#38d9cb' : (isFailed ? 'rgba(140,30,40,0.4)' : '#123548')) + ';color:' + (isActive ? '#022022' : '#f4ffff') + ';font-size:0.98rem;font-weight:700;cursor:pointer;outline:none;';
                            b.onclick = function() {{ window.xenonBridge.postMessage(JSON.stringify({{ action: 'switchPlayer', playerIdx: idx }})); }};
                            pRow.appendChild(b);
                        }});
                        card.appendChild(pRow);
                    }}

                    var actRow = document.createElement('div');
                    actRow.style.cssText = 'display:flex;flex-wrap:wrap;';
                    function makeAct(label, primary, fn) {{
                        var b = document.createElement('button');
                        b.setAttribute('data-xp-btn', '1');
                        b.textContent = label;
                        b.style.cssText = 'margin:0 0.6rem 0.5rem 0;padding:0.72rem 1.3rem;border-radius:999px;border:1.5px solid ' + (primary ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.16)') + ';background:' + (primary ? '#38d9cb' : '#143b4f') + ';color:' + (primary ? '#022022' : '#f4ffff') + ';font-size:0.98rem;font-weight:700;cursor:pointer;outline:none;';
                        b.onclick = fn;
                        actRow.appendChild(b);
                    }}
                    if (hasNext) {{
                        makeAct('Next: ' + ({JsQuote(_nextSubtitle)} || 'Episode'), true, function() {{
                            window.xenonBridge.postMessage(JSON.stringify({{ action: 'nextEpisode' }}));
                        }});
                    }}
                    makeAct('Retry', !hasNext, function() {{
                        window.xenonBridge.postMessage(JSON.stringify({{ action: 'retryPlayer' }}));
                    }});
                    makeAct('{cursorLabel}', false, function() {{
                        window.xenonBridge.postMessage(JSON.stringify({{ action: 'toggleCursor' }}));
                    }});
                    makeAct('Back to Xenon+', false, function() {{
                        window.xenonBridge.postMessage(JSON.stringify({{ action: 'returnToHub' }}));
                    }});
                    card.appendChild(actRow);
                    wrap.appendChild(card);
                    document.body.appendChild(wrap);

                    window.__xpBtns = Array.prototype.slice.call(wrap.querySelectorAll('[data-xp-btn]'));
                    window.__xpIdx = 0;
                    window.__xpHighlight = function(i) {{
                        if (!window.__xpBtns || !window.__xpBtns.length) return;
                        window.__xpIdx = (i + window.__xpBtns.length) % window.__xpBtns.length;
                        window.__xpBtns.forEach(function(el, k) {{
                            el.style.transform = k === window.__xpIdx ? 'scale(1.06)' : 'scale(1)';
                            el.style.boxShadow = k === window.__xpIdx ? '0 0 0 2px #ffffff' : 'none';
                        }});
                    }};
                    window.__xpHighlight(0);
                }})();
            ");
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
                ? "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#eab308','Xenon+ overlay'],['#3b82f6','Xenon+']]"
                : "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#3b82f6','Launcher']]";
            _webView.Eval($@"
                (function() {{
                    var tries = 0;
                    function mountHint() {{
                        if (!document.body) {{
                            if (++tries < 12) setTimeout(mountHint, 200);
                            return;
                        }}
                        var old = document.getElementById('xenon-native-hint');
                        if (old) old.remove();
                        var bar = document.createElement('div');
                        bar.id = 'xenon-native-hint';
                        bar.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;display:flex;align-items:center;padding:0.65em 1.35em;border-radius:999px;background:rgba(15,23,30,0.94);border:1px solid rgba(255,255,255,0.18);color:#f2f5f7;font-family:""Google Sans Flex"",system-ui,sans-serif;font-size:2vh;font-weight:600;z-index:2147483647;pointer-events:none;transition:opacity 250ms ease;';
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
                    }}
                    mountHint();
                }})();
            ");
        }

        private void ShowToast(string text)
        {
            var invScale = (1.0 / Math.Max(0.25, _activeZoom)).ToString("0.###", CultureInfo.InvariantCulture);
            _webView.Eval($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-native-toast');
                    if (old) old.remove();
                    var t = document.createElement('div');
                    t.id = 'xenon-native-toast';
                    t.textContent = {JsQuote(text)};
                    t.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;padding:0.62em 1.3em;border-radius:999px;background:#e6eef5;color:#0f171e;font-family:""Google Sans Flex"",system-ui,sans-serif;font-size:1.95vh;font-weight:700;z-index:2147483647;pointer-events:none;';
                    document.body.appendChild(t);
                    setTimeout(function() {{ t.remove(); }}, 1600);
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

        private bool IsDuplicateBack()
        {
            var now = DateTime.UtcNow.Ticks;
            if ((now - _lastBackTicks) < TimeSpan.TicksPerMillisecond * 150) return true;
            _lastBackTicks = now;
            return false;
        }

        private void OnBackButtonPressed(object sender, EventArgs e)
        {
            if (IsDuplicateBack()) return;
            HandleAction("back");
        }

        private bool HandleAction(string action)
        {
            if (string.IsNullOrEmpty(action)) return false;

            if (_isExternalSite)
            {
                if (action == "red") { _failedPlayers.Remove(_playerIdx); _playerErrorMsg = ""; _overlayOpen = false; _webView.Reload(); ShowToast("Refreshed"); return true; }
                if (action == "green") { SetCursorEnabled(!_cursorEnabled, true); return true; }
                if (action == "yellow" && _isPlayerMode) { TogglePlayerOverlay(); return true; }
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
                        if (_overlayOpen) ClosePlayerOverlay();
                        else ReturnToHub();
                        return true;
                    }
                    if (_webView.CanGoBack()) _webView.GoBack();
                    else GoHome();
                    return true;
                }

                if (_isPlayerMode && _overlayOpen)
                {
                    if (action == "left" || action == "up") { _webView.Eval("window.__xpHighlight && window.__xpHighlight(window.__xpIdx - 1);"); return true; }
                    if (action == "right" || action == "down") { _webView.Eval("window.__xpHighlight && window.__xpHighlight(window.__xpIdx + 1);"); return true; }
                    if (action == "enter") { _webView.Eval("window.__xpBtns && window.__xpBtns[window.__xpIdx] && window.__xpBtns[window.__xpIdx].click();"); return true; }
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
            if (action == "back" && IsDuplicateBack()) return;
            Tizen.Log.Info(LogTag, $"Legacy key name='{name}' action='{action}' external={_isExternalSite} player={_isPlayerMode} overlay={_overlayOpen}");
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
