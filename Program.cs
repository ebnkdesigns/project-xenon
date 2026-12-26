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
        public string title { get; set; }
        public string subtitle { get; set; }
        public string status { get; set; }
        public string reason { get; set; }
        public float zoom { get; set; } = 1.0f;
        public int hintSec { get; set; } = 10;
        public int timeoutSec { get; set; } = 8;
        public bool autoFallback { get; set; } = true;
        public string cursorMode { get; set; } = "off"; // "off" | "on" | "outside-tv"
        public List<PlayerEntry> players { get; set; }
        public int playerIdx { get; set; }
        public List<PlayerEntry> nextPlayers { get; set; }
        public string nextSubtitle { get; set; }
        public int nextSeason { get; set; }
        public int nextEpisode { get; set; }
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
        private bool _overlayOpen;
        private bool _pendingReturnToHub;
        private bool _autoFallback = true;
        private string _playerTitle = "";
        private string _playerSubtitle = "";
        private string _playerErrorMsg = "";
        private List<PlayerEntry> _playerEntries = new List<PlayerEntry>();
        private HashSet<int> _failedPlayers = new HashSet<int>();
        private int _playerIdx;
        private List<PlayerEntry> _nextPlayerEntries = new List<PlayerEntry>();
        private string _nextSubtitle = "";
        private int _nextSeason;
        private int _nextEpisode;
        private bool _advancedToNext;
        private int _activeSeason;
        private int _activeEpisode;
        private string _activePlayerName = "";
        private string _lastAttemptedUrl = "";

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
            _webView.PageLoadError += OnPageLoadError;
            _webView.KeyEvent += OnWebViewKeyEvent;

            window.Add(_webView);

            // Suppress Tizen NUI's default cyan/blue focus rectangle around the fullscreen WebView
            try
            {
                FocusManager.Instance.FocusIndicator = new View
                {
                    Size2D = new Size2D(0, 0),
                    Opacity = 0.0f
                };
            }
            catch (Exception ex)
            {
                Tizen.Log.Warn(LogTag, $"FocusIndicator disable failed: {ex.Message}");
            }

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
            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
            FocusWebView();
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

            _activeZoom = 1.0f;
            _activeCursorMode = "off";
            SetCursorEnabled(false, showToast: false);
            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(_homeUrl);
            FocusWebView();
        }

        private void OpenPlayer(BridgeMessage msg)
        {
            if (msg == null || string.IsNullOrWhiteSpace(msg.url)) return;

            ResetPlayerState();
            _isExternalSite = true;
            _isPlayerMode = true;
            _pendingReturnToHub = false;
            _playerTitle = msg.title ?? "Xenon+";
            _playerSubtitle = msg.subtitle ?? "";
            _playerEntries = msg.players ?? new List<PlayerEntry>();
            _playerIdx = _playerEntries.Count > 0 ? Math.Max(0, Math.Min(_playerEntries.Count - 1, msg.playerIdx)) : 0;
            _activePlayerName = _playerEntries.Count > 0 ? (_playerEntries[_playerIdx]?.name ?? "") : "";
            _autoFallback = msg.autoFallback;
            _nextPlayerEntries = msg.nextPlayers ?? new List<PlayerEntry>();
            _nextSubtitle = msg.nextSubtitle ?? "";
            _nextSeason = msg.nextSeason;
            _nextEpisode = msg.nextEpisode;
            _activeZoom = 1.0f;
            _hintSec = Math.Max(0, Math.Min(30, msg.hintSec));
            _activeCursorMode = "on";
            _cursorX = _screenW / 2;
            _cursorY = _screenH / 2;
            _lastAttemptedUrl = msg.url;

            _webView.PageZoomFactor = 1.0f;
            _webView.LoadUrl(msg.url);
            FocusWebView();
            SetCursorEnabled(true, showToast: false);
        }

        private void SwitchToPlayerIndex(int idx)
        {
            if (!_isPlayerMode || idx < 0 || idx >= _playerEntries.Count) return;
            var target = _playerEntries[idx];
            if (target == null || string.IsNullOrWhiteSpace(target.url)) return;
            _playerIdx = idx;
            _activePlayerName = target.name ?? "";
            _playerErrorMsg = "";
            _overlayOpen = false;
            _lastAttemptedUrl = target.url;
            _webView.LoadUrl(target.url);
            FocusWebView();
            ShowToast(string.IsNullOrWhiteSpace(_activePlayerName) ? "Switching player" : _activePlayerName);
        }

        private void SwitchNextPlayer()
        {
            if (!_isPlayerMode || _playerEntries.Count < 2) return;
            var nextIdx = (_playerIdx + 1) % _playerEntries.Count;
            SwitchToPlayerIndex(nextIdx);
        }

        private void PlayNextEpisode()
        {
            if (!_isPlayerMode || _nextPlayerEntries.Count == 0) return;
            _playerEntries = new List<PlayerEntry>(_nextPlayerEntries);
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
            if (target == null || string.IsNullOrWhiteSpace(target.url)) return;
            _activePlayerName = target.name ?? "";
            _lastAttemptedUrl = target.url;
            _webView.LoadUrl(target.url);
            FocusWebView();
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
                        var nextName = _playerEntries[i]?.name ?? "Next player";
                        ShowToast($"{failedName} unavailable — trying {nextName}");
                        SwitchToPlayerIndex(i);
                        return;
                    }
                }
            }

            _overlayOpen = true;
            InjectPlayerOverlay(true);
        }

        private void OpenExternalSite(string url, float zoom, int hintSec, string cursorMode)
        {
            if (string.IsNullOrWhiteSpace(url)) return;

            ResetPlayerState();
            _isExternalSite = true;
            _pendingReturnToHub = false;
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
                        OpenPlayer(msg);
                        break;
                    case "switchPlayer":
                        SwitchToPlayerIndex(msg.playerIdx);
                        break;
                    case "retryPlayer":
                        _failedPlayers.Remove(_playerIdx);
                        _playerErrorMsg = "";
                        _overlayOpen = false;
                        _webView.ReloadWithoutCache();
                        break;
                    case "nextEpisode":
                        PlayNextEpisode();
                        break;
                    case "closeOverlay":
                        ClosePlayerOverlay();
                        break;
                    case "playerProbe":
                        if (msg.status == "missing")
                        {
                            HandlePlayerFailure(msg.reason ?? "Content not found on this player.");
                        }
                        break;
                    case "goHome":
                        GoHome();
                        break;
                    case "returnToHub":
                        ReturnToHub();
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

        private void OnPageLoadError(object sender, WebViewPageLoadErrorEventArgs e)
        {
            if (!_isPlayerMode) return;
            Tizen.Log.Warn(LogTag, $"Player PageLoadError on {_lastAttemptedUrl}");
            HandlePlayerFailure("Page failed to load.");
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
                    var payload = "null";
                    if (_activeSeason > 0 || !string.IsNullOrEmpty(_activePlayerName))
                    {
                        payload = JsonSerializer.Serialize(new
                        {
                            season = _activeSeason > 0 ? (int?)_activeSeason : null,
                            episode = _activeEpisode > 0 ? (int?)_activeEpisode : null,
                            lastProvider = string.IsNullOrEmpty(_activePlayerName) ? null : _activePlayerName
                        });
                    }
                    _activeSeason = 0;
                    _activeEpisode = 0;
                    _activePlayerName = "";
                    _webView.EvaluateJavaScript($"window.Xenon && window.Xenon.app && typeof window.Xenon.app.restoreHub === 'function' && window.Xenon.app.restoreHub({payload});");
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
                if (_isPlayerMode) InjectAvailabilityProbe();
            }
        }

        // Conservative probe: only flags unmistakably empty/404 pages so valid SPA players never false-alarm.
        private void InjectAvailabilityProbe()
        {
            _webView.EvaluateJavaScript(@"
                (function() {
                    if (window.__xenonProbeTimer) clearTimeout(window.__xenonProbeTimer);
                    window.__xenonProbeTimer = setTimeout(function() {
                        try {
                            if (!document.body) return;
                            var hasMedia = document.querySelector('video, iframe, canvas, embed, object');
                            if (hasMedia) return;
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
            _webView.EvaluateJavaScript("(function(){var el=document.getElementById('xenon-player-overlay');if(el)el.remove();})();");
        }

        private void InjectPlayerOverlay(bool isErrorState)
        {
            var titleJson = JsonSerializer.Serialize(_playerTitle ?? "Xenon+");
            var subJson = JsonSerializer.Serialize(_playerSubtitle ?? "");
            var errJson = JsonSerializer.Serialize(isErrorState ? (_playerErrorMsg ?? "Player failed to load.") : "");
            var playersJson = JsonSerializer.Serialize(_playerEntries);
            var failedArr = new List<int>(_failedPlayers);
            var failedJson = JsonSerializer.Serialize(failedArr);
            var hasNext = _nextPlayerEntries.Count > 0 ? "true" : "false";
            var nextSubJson = JsonSerializer.Serialize(_nextSubtitle ?? "Next episode");
            var cursorLabel = _cursorEnabled ? "Cursor: ON" : "Cursor: OFF";

            _webView.EvaluateJavaScript($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-player-overlay');
                    if (old) old.remove();
                    var players = {playersJson};
                    var failed = {failedJson};
                    var activeIdx = {_playerIdx};
                    var hasNext = {hasNext};
                    var errMsg = {errJson};

                    var wrap = document.createElement('div');
                    wrap.id = 'xenon-player-overlay';
                    wrap.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(3,12,24,0.82);display:flex;align-items:center;justify-content:center;z-index:2147483646;font-family:""Google Sans Flex"",system-ui,-apple-system,sans-serif;color:#f4ffff;padding:3vh;';

                    var card = document.createElement('div');
                    card.style.cssText = 'width:46rem;max-width:90vw;background:linear-gradient(155deg,#082030 0%,#0b2f3f 100%);border:1px solid rgba(255,255,255,0.18);border-radius:1.4rem;padding:1.6rem 1.8rem;display:flex;flex-direction:column;gap:1.1rem;';

                    var head = document.createElement('div');
                    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:1rem;';
                    var titleBox = document.createElement('div');
                    var h = document.createElement('div');
                    h.textContent = {titleJson};
                    h.style.cssText = 'font-size:1.7rem;font-weight:800;line-height:1.1;';
                    titleBox.appendChild(h);
                    if ({subJson}) {{
                        var s = document.createElement('div');
                        s.textContent = {subJson};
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
                        banner.style.cssText = 'padding:0.75rem 1rem;border-radius:0.85rem;background:rgba(180,35,45,0.34);border:1px solid rgba(255,140,145,0.4);color:#ffdada;font-size:0.98rem;font-weight:600;';
                        card.appendChild(banner);
                    }}

                    if (players.length > 0) {{
                        var plLbl = document.createElement('div');
                        plLbl.textContent = 'Players';
                        plLbl.style.cssText = 'font-size:0.85rem;font-weight:700;color:#7eece3;text-transform:uppercase;letter-spacing:0.06em;';
                        card.appendChild(plLbl);

                        var pRow = document.createElement('div');
                        pRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.55rem;';
                        players.forEach(function(p, idx) {{
                            var isFailed = failed.indexOf(idx) !== -1;
                            var isActive = idx === activeIdx;
                            var b = document.createElement('button');
                            b.setAttribute('data-xp-btn', '1');
                            b.textContent = p.name + (isFailed ? ' (failed)' : '');
                            b.style.cssText = 'padding:0.65rem 1.2rem;border-radius:999px;border:1.5px solid ' + (isActive ? 'rgba(126,246,234,0.85)' : 'rgba(255,255,255,0.16)') + ';background:' + (isActive ? 'linear-gradient(135deg,#7ef6ea,#38d9cb)' : (isFailed ? 'rgba(140,30,40,0.4)' : '#123548')) + ';color:' + (isActive ? '#022022' : '#f4ffff') + ';font-size:0.98rem;font-weight:700;cursor:pointer;outline:none;';
                            b.onclick = function() {{ window.xenonBridge.postMessage(JSON.stringify({{ action: 'switchPlayer', playerIdx: idx }})); }};
                            pRow.appendChild(b);
                        }});
                        card.appendChild(pRow);
                    }}

                    var actRow = document.createElement('div');
                    actRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.6rem;margin-top:0.2rem;';

                    function makeAct(label, primary, fn) {{
                        var b = document.createElement('button');
                        b.setAttribute('data-xp-btn', '1');
                        b.textContent = label;
                        b.style.cssText = 'padding:0.72rem 1.3rem;border-radius:999px;border:1.5px solid ' + (primary ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.16)') + ';background:' + (primary ? 'linear-gradient(135deg,#7ef6ea,#38d9cb)' : '#143b4f') + ';color:' + (primary ? '#022022' : '#f4ffff') + ';font-size:0.98rem;font-weight:700;cursor:pointer;outline:none;';
                        b.onclick = fn;
                        actRow.appendChild(b);
                        return b;
                    }}

                    if (hasNext) {{
                        makeAct('Next: ' + ({nextSubJson} || 'Episode'), true, function() {{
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
                ? "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#eab308','Xenon+ overlay'],['#3b82f6','Xenon+']]"
                : "[['#ef4444','Refresh'],['#22c55e','Toggle cursor'],['#3b82f6','Launcher']]";
            _webView.EvaluateJavaScript($@"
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
                        bar.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;display:flex;align-items:center;gap:1.1em;padding:0.65em 1.35em;border-radius:999px;background:rgba(15,23,30,0.94);border:1px solid rgba(255,255,255,0.18);color:#f2f5f7;font-family:""Google Sans Flex"",system-ui,sans-serif;font-size:2vh;font-weight:600;z-index:2147483647;pointer-events:none;transition:opacity 250ms ease;';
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
                    }}
                    mountHint();
                }})();
            ");
        }

        private void ShowToast(string text)
        {
            var safe = (text ?? "").Replace("\\", "\\\\").Replace("'", "\\'");
            var invScale = (1.0 / Math.Max(0.25, _activeZoom)).ToString("0.###", CultureInfo.InvariantCulture);
            _webView.EvaluateJavaScript($@"
                (function() {{
                    if (!document.body) return;
                    var old = document.getElementById('xenon-native-toast');
                    if (old) old.remove();
                    var t = document.createElement('div');
                    t.id = 'xenon-native-toast';
                    t.textContent = '{safe}';
                    t.style.cssText = 'position:fixed;bottom:3.5vh;left:50%;transform:translateX(-50%) scale({invScale});transform-origin:center bottom;padding:0.62em 1.3em;border-radius:999px;background:#e6eef5;color:#0f171e;font-family:""Google Sans Flex"",system-ui,sans-serif;font-size:1.95vh;font-weight:700;z-index:2147483647;pointer-events:none;';
                    document.body.appendChild(t);
                    setTimeout(function() {{ t.remove(); }}, 1600);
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
            if (key.Time != 0 && key.Time == _lastKeyTime && sig == _lastKeySig) return true;
            if (sig == _lastKeySig && (nowTicks - _lastKeyTicks) < TimeSpan.TicksPerMillisecond * 40) return true;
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

            Tizen.Log.Info(LogTag, $"Key name='{name}' code={code} action='{action}' external={_isExternalSite} player={_isPlayerMode} overlay={_overlayOpen}");
            if (action == null) return false;

            if (_isExternalSite)
            {
                if (action == "red") { _failedPlayers.Remove(_playerIdx); _playerErrorMsg = ""; _overlayOpen = false; _webView.ReloadWithoutCache(); ShowToast("Refreshed"); return true; }
                if (action == "green") { SetCursorEnabled(!_cursorEnabled, showToast: true); return true; }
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

                // When the Xenon+ player overlay is open, D-pad & OK drive the overlay directly
                if (_isPlayerMode && _overlayOpen)
                {
                    if (action == "left" || action == "up") { _webView.EvaluateJavaScript("window.__xpHighlight && window.__xpHighlight(window.__xpIdx - 1);"); return true; }
                    if (action == "right" || action == "down") { _webView.EvaluateJavaScript("window.__xpHighlight && window.__xpHighlight(window.__xpIdx + 1);"); return true; }
                    if (action == "enter") { _webView.EvaluateJavaScript("window.__xpBtns && window.__xpBtns[window.__xpIdx] && window.__xpBtns[window.__xpIdx].click();"); return true; }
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

            _webView.EvaluateJavaScript(
                $"window.Xenon && window.Xenon.app && typeof window.Xenon.app.handleNativeAction === 'function' && window.Xenon.app.handleNativeAction('{action}');"
            );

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
