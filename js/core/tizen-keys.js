/* Samsung Tizen TV remote key codes & tvinputdevice registration */
window.Xenon = window.Xenon || {};

(function () {
  const KEYS = {
    LEFT: 37,
    UP: 38,
    RIGHT: 39,
    DOWN: 40,
    ENTER: 13,
    RETURN: 10009,
    ESC: 27,
    BACKSPACE: 8,
    PLAY: 415,
    PAUSE: 19,
    PLAY_PAUSE: 10252,
    STOP: 413,
    REWIND: 412,
    FF: 417,
    RED: 403,
    GREEN: 404,
    YELLOW: 405,
    BLUE: 406,
    INFO: 457
  };

  const REGISTER_NAMES = [
    "MediaPlayPause", "MediaPlay", "MediaPause", "MediaStop",
    "MediaRewind", "MediaFastForward",
    "ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue",
    "Info"
  ];

  function registerTizenKeys() {
    try {
      if (!window.tizen || !tizen.tvinputdevice) return;
      const supported = tizen.tvinputdevice.getSupportedKeys().map((k) => k.name);
      for (const name of REGISTER_NAMES) {
        if (!supported.includes(name)) continue;
        try { tizen.tvinputdevice.registerKey(name); } catch (_) {}
      }
    } catch (_) {
      // Safe no-op in desktop browser
    }
  }

  function normalizeAction(e) {
    const code = e.keyCode || e.which;
    if (code === KEYS.LEFT) return "left";
    if (code === KEYS.RIGHT) return "right";
    if (code === KEYS.UP) return "up";
    if (code === KEYS.DOWN) return "down";
    if (code === KEYS.ENTER) return "enter";
    if (code === KEYS.RETURN || code === KEYS.ESC) return "back";
    if (code === KEYS.PLAY_PAUSE || code === KEYS.PLAY || code === KEYS.PAUSE) return "playpause";
    if (code === KEYS.REWIND) return "rewind";
    if (code === KEYS.FF) return "ff";
    if (code === KEYS.STOP) return "stop";
    if (code === KEYS.RED) return "red";
    if (code === KEYS.GREEN) return "green";
    if (code === KEYS.YELLOW) return "yellow";
    if (code === KEYS.BLUE) return "blue";
    if (code === KEYS.INFO) return "info";
    if (!isTextInput(document.activeElement) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = (e.key || "").toLowerCase();
      if (k === "r") return "red";
      if (k === "g") return "green";
      if (k === "y") return "yellow";
      if (k === "b") return "blue";
    }
    if (code === KEYS.BACKSPACE) {
      if (!isTextInput(document.activeElement)) return "back";
    }
    return null;
  }

  function isTextInput(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") {
      const t = (el.type || "text").toLowerCase();
      return !["button", "checkbox", "radio", "submit"].includes(t);
    }
    return false;
  }

  Xenon.keys = {
    CODES: KEYS,
    init() {
      registerTizenKeys();
    },
    normalizeAction,
    isTextInput,
    exitApp() {
      try {
        if (window.xenonBridge && typeof window.xenonBridge.postMessage === "function") {
          window.xenonBridge.postMessage(JSON.stringify({ action: "exit" }));
          return;
        }
        if (window.tizen && tizen.application) {
          tizen.application.getCurrentApplication().exit();
          return;
        }
      } catch (_) {}
      Xenon.toast.show("On Samsung TV, this exits the app.", "info");
    }
  };
})();
