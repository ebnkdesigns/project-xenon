/* Virtual cursor for Xenon+ (DPI-scaled, smooth & throttled for TV performance) */
window.Xenon = window.Xenon || {};

(function () {
  let enabled = false;
  let x = Math.round(window.innerWidth / 2);
  let y = Math.round(window.innerHeight / 2);
  let hoveredEl = null;
  let lastDir = "";
  let lastMoveAt = 0;
  let lastHoverAt = 0;
  let streak = 0;

  function dpiScale() {
    return Math.max(0.65, Math.min(2.5, window.innerHeight / 1080));
  }

  function hotspot() {
    const s = dpiScale();
    return { x: Math.round(5 * s), y: Math.round(4 * s) };
  }

  function node() {
    return document.getElementById("virtual-cursor");
  }

  function updateHover(force = false) {
    const now = Date.now();
    if (!force && now - lastHoverAt < 50) return;
    lastHoverAt = now;
    const target = document.elementFromPoint(x, y);
    const focusable = target && target.closest ? target.closest("[data-focusable]") : null;
    if (hoveredEl && hoveredEl !== focusable) {
      hoveredEl.classList.remove("is-focused");
    }
    hoveredEl = focusable;
    if (hoveredEl) {
      hoveredEl.classList.add("is-focused");
    }
  }

  function render(instant = false) {
    const el = node();
    if (!el) return;
    const hs = hotspot();
    if (instant) el.style.transition = "none";
    el.style.transform = `translate3d(${Math.round(x - hs.x)}px, ${Math.round(y - hs.y)}px, 0)`;
    if (instant) {
      void el.offsetWidth;
      el.style.transition = "";
    }
    updateHover(instant);
  }

  function clamp() {
    const pad = Math.round(4 * dpiScale());
    x = Math.max(pad, Math.min(window.innerWidth - pad, x));
    y = Math.max(pad, Math.min(window.innerHeight - pad, y));
  }

  Xenon.cursor = {
    isEnabled: () => enabled,

    enable(silent = false) {
      enabled = true;
      streak = 0;
      lastDir = "";
      x = Math.round(window.innerWidth / 2);
      y = Math.round(window.innerHeight / 2);
      const el = node();
      if (el) el.classList.remove("hidden");
      render(true);
      if (!silent) Xenon.toast.show("Cursor on", "info", 1200);
    },

    disable(silent = false) {
      enabled = false;
      streak = 0;
      lastDir = "";
      if (hoveredEl) {
        hoveredEl.classList.remove("is-focused");
        hoveredEl = null;
      }
      const el = node();
      if (el) el.classList.add("hidden");
      if (!silent) Xenon.toast.show("Cursor off", "info", 1100);
    },

    toggle() {
      if (enabled) this.disable();
      else this.enable();
      return enabled;
    },

    move(dir) {
      if (!enabled) return false;
      const now = Date.now();
      if (dir === lastDir && now - lastMoveAt < 240) {
        streak = Math.min(8, streak + 1);
      } else {
        streak = 0;
      }
      lastDir = dir;
      lastMoveAt = now;

      const s = dpiScale();
      const base = Math.max(4, Math.round(8 * s));
      const max = Math.max(base + 4, Math.round(16 * s));
      const step = Math.min(max, base + Math.round(streak * s));

      if (dir === "left") x -= step;
      if (dir === "right") x += step;
      if (dir === "up") y -= step;
      if (dir === "down") y += step;

      const scroller = document.querySelector(".hub-main");
      if (scroller) {
        const edge = Math.round(90 * s);
        const scrollStep = Math.round(40 * s);
        if (y > window.innerHeight - edge && dir === "down") scroller.scrollTop += scrollStep;
        if (y < edge && dir === "up") scroller.scrollTop -= scrollStep;
      }
      clamp();
      render(false);
      return true;
    },

    click() {
      if (!enabled) return false;
      const el = node();
      if (el) {
        el.classList.add("clicking");
        setTimeout(() => el.classList.remove("clicking"), 110);
      }
      const target = document.elementFromPoint(x, y);
      const clickable = (target && target.closest && target.closest("[data-focusable], button, a, input")) || target;
      if (clickable && typeof clickable.focus === "function" && Xenon.keys.isTextInput(clickable)) {
        clickable.focus();
      } else if (clickable && typeof clickable.click === "function") {
        clickable.click();
      }
      return true;
    }
  };
})();
