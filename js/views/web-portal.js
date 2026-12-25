/* Fullscreen Portal — No navbar. Red = Refresh, Green = Focus toggle, Blue = Launcher */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  let rootEl = null;
  let frameEl = null;
  let hintEl = null;
  let hintTimer = null;
  let currentUrl = "";
  let currentZoom = 1;

  function makeFrame() {
    const iframe = Xenon.dom.el("iframe", {
      class: "portal-frame",
      src: currentUrl,
      allow: "autoplay *; fullscreen *; encrypted-media; picture-in-picture; clipboard-write",
      allowfullscreen: true,
      referrerpolicy: "no-referrer-when-downgrade"
    });
    iframe.style.setProperty("--portal-zoom", String(currentZoom));
    return iframe;
  }

  function showColorHint() {
    const { el } = Xenon.dom;
    clearTimeout(hintTimer);
    if (hintEl) hintEl.remove();

    const sec = Xenon.storage.getSettings().portalHintSec;
    if (!sec || sec <= 0) return;

    hintEl = el("div", { class: "portal-hint", "aria-live": "polite" }, [
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot red" }), "Refresh"]),
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot green" }), "Switch focus"]),
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot blue" }), "Launcher"])
    ]);

    document.body.appendChild(hintEl);
    hintTimer = setTimeout(() => {
      if (!hintEl) return;
      const node = hintEl;
      node.classList.add("leaving");
      setTimeout(() => {
        node.remove();
        if (hintEl === node) hintEl = null;
      }, 440);
    }, sec * 1000);
  }

  function reloadFrame() {
    if (!rootEl || !currentUrl) return;
    const fresh = makeFrame();
    if (frameEl && frameEl.parentNode === rootEl) {
      rootEl.replaceChild(fresh, frameEl);
    } else {
      Xenon.dom.clear(rootEl);
      rootEl.appendChild(fresh);
    }
    frameEl = fresh;
    Xenon.toast.show("Refreshed", "info", 1200);
  }

  Xenon.views.portal = {
    mount(container, params = {}) {
      const { el } = Xenon.dom;
      currentUrl = params.url || "https://catflix.mov/tv";
      currentZoom = Number(params.zoom) > 0 ? Number(params.zoom) : 1;

      // Inside Tizen .NET (.tpk), hand off to native top-level WebView
      // (no iframe, real working cursor on every site, auto /tv/ detection)
      if (window.xenonBridge && typeof window.xenonBridge.postMessage === "function") {
        const hintSec = Xenon.storage.getSettings().portalHintSec;
        window.xenonBridge.postMessage(JSON.stringify({
          action: "openSite",
          url: currentUrl,
          zoom: currentZoom,
          hintSec
        }));
        return;
      }

      // Desktop browser preview fallback
      frameEl = makeFrame();
      rootEl = el("div", { class: "portal-view" }, [frameEl]);
      container.appendChild(rootEl);
      showColorHint();
      try { window.focus(); } catch (_) {}
    },

    unmount() {
      clearTimeout(hintTimer);
      hintTimer = null;
      if (hintEl) { hintEl.remove(); hintEl = null; }
      rootEl = null;
      frameEl = null;
      currentUrl = "";
      currentZoom = 1;
    },

    onAction(action) {
      if (action === "red") {
        reloadFrame();
        return true;
      }
      if (action === "green") {
        if (document.activeElement === frameEl) {
          try { window.focus(); } catch (_) {}
          Xenon.toast.show("App shortcuts active", "info", 1200);
        } else if (frameEl) {
          try { frameEl.focus(); } catch (_) {}
          Xenon.toast.show("Site controls active", "info", 1200);
        }
        return true;
      }
      if (action === "blue") {
        Xenon.app.navigate("launcher");
        return true;
      }
      return false;
    },

    onBack() {
      Xenon.app.navigate("launcher");
    }
  };
})();
