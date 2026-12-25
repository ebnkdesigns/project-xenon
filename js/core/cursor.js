/* Virtual cursor for Xenon+ (same-origin UI — actually hovers, scrolls & clicks) */
window.Xenon = window.Xenon || {};

(function () {
  let enabled = false;
  let x = Math.round(window.innerWidth / 2);
  let y = Math.round(window.innerHeight / 2);
  let hoveredEl = null;
  const STEP = 30;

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

  function render() {
    const el = node();
    if (!el) return;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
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
      x = Math.round(window.innerWidth / 2);
      y = Math.round(window.innerHeight / 2);
      const el = node();
      if (el) el.classList.remove("hidden");
      render();
      Xenon.toast.show("Cursor on", "info", 1200);
    },

    disable() {
      enabled = false;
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
      if (dir === "left") x -= STEP;
      if (dir === "right") x += STEP;
      if (dir === "up") y -= STEP;
      if (dir === "down") y += STEP;

      // Auto-scroll nearest scrollable parent when nearing viewport edges
      const scroller = document.querySelector(".hub-main");
      if (scroller) {
        if (y > window.innerHeight - 90 && dir === "down") scroller.scrollTop += 60;
        if (y < 90 && dir === "up") scroller.scrollTop -= 60;
      }
      clamp();
      render();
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
