/* Spatial D-pad focus engine with smooth carousel centering for 10-foot TV UI */
window.Xenon = window.Xenon || {};

(function () {
  let current = null;
  let customScope = null;
  let scrollRafId = null;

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

  function animateScrollLeft(track, targetLeft) {
    if (scrollRafId) {
      cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
    }
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const dest = Math.max(0, Math.min(max, Math.round(targetLeft)));
    const start = track.scrollLeft;
    const delta = dest - start;
    if (Math.abs(delta) < 2) {
      track.scrollLeft = dest;
      return;
    }
    const duration = 170;
    const t0 = performance.now ? performance.now() : Date.now();
    function step(now) {
      const t = Math.min(1, ((now || Date.now()) - t0) / duration);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      track.scrollLeft = start + delta * ease;
      if (t < 1) {
        scrollRafId = requestAnimationFrame(step);
      } else {
        scrollRafId = null;
        track.scrollLeft = dest;
      }
    }
    scrollRafId = requestAnimationFrame(step);
  }

  function centerInCarousel(el) {
    const track = el.closest ? el.closest(".row-track, .cast-row") : null;
    if (!track || track.scrollWidth <= track.clientWidth) return false;
    const tr = track.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const cardCenter = (er.left - tr.left) + track.scrollLeft + er.width / 2;
    const targetLeft = cardCenter - track.clientWidth / 2;
    animateScrollLeft(track, targetLeft);
    return true;
  }

  function ensureVerticalVisible(el) {
    const scroller = el.closest ? el.closest(".hub-main, .settings-view, .launcher-bento, .scroll-y") : null;
    if (!scroller) return;
    const sr = scroller.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const pad = Math.round(sr.height * 0.08);
    if (er.top < sr.top + pad) {
      scroller.scrollTop += (er.top - sr.top - pad);
    } else if (er.bottom > sr.bottom - pad) {
      scroller.scrollTop += (er.bottom - sr.bottom + pad);
    }
  }

  function setFocus(el, scroll = true) {
    if (!el) return;
    if (current && current !== el) current.classList.remove("is-focused");
    current = el;
    current.classList.add("is-focused");
    if (scroll) {
      const handledHorizontal = centerInCarousel(el);
      ensureVerticalVisible(el);
      if (!handledHorizontal && typeof el.scrollIntoView === "function") {
        try {
          el.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
        } catch (_) {
          el.scrollIntoView(false);
        }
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

    for (let i = 0; i < items.length; i++) {
      const el = items[i];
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
