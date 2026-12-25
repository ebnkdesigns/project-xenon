/* Virtual cursor for Xenon+ (same-origin UI — smooth, precise D-pad hover, scroll & click) */
window.Xenon = window.Xenon || {};

(function () {
  let enabled = false;
  let x = Math.round(window.innerWidth / 2);
  let y = Math.round(window.innerHeight / 2);
  let hoveredEl = null;
  let lastDir = "";
  let lastMoveAt = 0;
  let streak = 0;

  const BASE_STEP = 14;
  const MAX_STEP = 24;

  function node() {
    return document.getElementById("virtual-cursor");
  }

  function updateHover() {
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
    if (instant) el.style.transition = "none";
    el.style.transform = `translate3d(${Math.round(x - 4)}px, ${Math.round(y - 3)}px, 0)`;
    if (instant) {
      // Force layout so the next move glides smoothly instead of snapping
      void el.offsetWidth;
      el.style.transition = "";
    }
    updateHover();
  }

  function clamp() {
    x = Math.max(4, Math.min(window.innerWidth - 4, x));
    y = Math.max(4, Math.min(window.innerHeight - 4, y));
  }

  Xenon.cursor = {
    isEnabled: () => enabled,

    enable() {
      enabled = true;
      streak = 0;
      lastDir = "";
      x = Math.round(window.innerWidth / 2);
      y = Math.round(window.innerHeight / 2);
      const el = node();
      if (el) el.classList.remove("hidden");
      render(true);
      Xenon.toast.show("Cursor on", "info", 1200);
    },

    disable() {
      enabled = false;
      streak = 0;
      lastDir = "";
      if (hoveredEl) {
        hoveredEl.classList.remove("is-focused");
        hoveredEl = null;
      }
      const el = node();
      if (el) el.classList.add("hidden");
      Xenon.toast.show("Cursor off", "info", 1100);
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
        streak = Math.min(5, streak + 1);
      } else {
        streak = 0;
      }
      lastDir = dir;
      lastMoveAt = now;

      const step = Math.min(MAX_STEP, BASE_STEP + streak * 2);
      if (dir === "left") x -= step;
      if (dir === "right") x += step;
      if (dir === "up") y -= step;
      if (dir === "down") y += step;

      // Auto-scroll nearest scrollable parent when nearing viewport edges
      const scroller = document.querySelector(".hub-main");
      if (scroller) {
        if (y > window.innerHeight - 90 && dir === "down") scroller.scrollTop += 40;
        if (y < 90 && dir === "up") scroller.scrollTop -= 40;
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
        setTimeout(() => el.classList.remove("clicking"), 130);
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
