/* Spatial D-pad focus engine for 10-foot TV UI */
window.Xenon = window.Xenon || {};

(function () {
  let current = null;
  let customScope = null;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.disabled) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function getScope() {
    if (customScope && customScope.isConnected) return customScope;
    const modal = document.getElementById("modal-layer");
    if (modal && !modal.classList.contains("hidden")) return modal;
    const player = document.getElementById("player-layer");
    if (player && !player.classList.contains("hidden")) return player;
    return document.getElementById("view-container") || document.body;
  }

  function getFocusable() {
    const scope = getScope();
    return Array.from(scope.querySelectorAll("[data-focusable]")).filter(isVisible);
  }

  function setFocus(el, scroll = true) {
    if (!el) return;
    if (current && current !== el) current.classList.remove("is-focused");
    current = el;
    current.classList.add("is-focused");
    if (scroll && typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      } catch (_) {
        el.scrollIntoView(false);
      }
    }
    try { el.focus({ preventScroll: true }); } catch (_) {}
  }

  function findNext(dir) {
    const items = getFocusable();
    if (!items.length) return null;
    if (!current || !isVisible(current) || !getScope().contains(current)) {
      return items[0];
    }

    const a = current.getBoundingClientRect();
    const acx = a.left + a.width / 2;
    const acy = a.top + a.height / 2;

    let best = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === current) continue;
      const b = el.getBoundingClientRect();
      const bcx = b.left + b.width / 2;
      const bcy = b.top + b.height / 2;
      const dx = bcx - acx;
      const dy = bcy - acy;

      let primary = 0;
      let ortho = 0;
      let aligned = false;

      if (dir === "right") {
        if (dx <= 6) continue;
        primary = dx;
        ortho = Math.abs(dy);
        aligned = Math.max(a.top, b.top) < Math.min(a.bottom, b.bottom);
      } else if (dir === "left") {
        if (dx >= -6) continue;
        primary = -dx;
        ortho = Math.abs(dy);
        aligned = Math.max(a.top, b.top) < Math.min(a.bottom, b.bottom);
      } else if (dir === "down") {
        if (dy <= 6) continue;
        primary = dy;
        ortho = Math.abs(dx);
        aligned = Math.max(a.left, b.left) < Math.min(a.right, b.right);
      } else if (dir === "up") {
        if (dy >= -6) continue;
        primary = -dy;
        ortho = Math.abs(dx);
        aligned = Math.max(a.left, b.left) < Math.min(a.right, b.right);
      }

      // Strongly prefer elements sharing the same row (left/right) or column (up/down)
      // so pressing Left on Save hits Back instead of jumping down to a switch below.
      const penalty = aligned ? 0 : 10000;
      const score = penalty + primary + ortho * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  Xenon.focus = {
    setScope(el) { customScope = el || null; },
    getCurrent() { return current; },
    set(el, scroll = true) { setFocus(el, scroll); },
    focusFirst(container) {
      const target = container
        ? Array.from(container.querySelectorAll("[data-focusable]")).find(isVisible)
        : getFocusable()[0];
      if (target) setFocus(target, false);
    },
    move(dir) {
      const next = findNext(dir);
      if (next) {
        setFocus(next, true);
        return true;
      }
      return false;
    },
    activate() {
      if (!current || !isVisible(current)) {
        this.focusFirst();
        return;
      }
      if (Xenon.keys.isTextInput(current)) {
        current.focus();
        return;
      }
      current.click();
    },
    syncMouseFocus() {
      document.addEventListener("pointerover", (e) => {
        const target = e.target && e.target.closest ? e.target.closest("[data-focusable]") : null;
        if (target && isVisible(target) && getScope().contains(target)) {
          if (current && current !== target) current.classList.remove("is-focused");
          current = target;
          target.classList.add("is-focused");
        }
      });
    }
  };
})();
