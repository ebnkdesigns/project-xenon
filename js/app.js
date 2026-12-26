/* Main Router & Remote Key Dispatcher */
window.Xenon = window.Xenon || {};

(function () {
  let activeView = null;
  let activeName = "";

  function navigate(name, params) {
    const view = Xenon.views && Xenon.views[name];
    if (!view) return;
    const container = document.getElementById("view-container");
    if (activeView && typeof activeView.unmount === "function") {
      try { activeView.unmount(); } catch (_) {}
    }
    Xenon.dom.clear(container);
    activeView = view;
    activeName = name;
    view.mount(container, params || {});
  }

  let lastDomAction = "";
  let lastDomAt = 0;
  let lastNativeAction = "";
  let lastNativeAt = 0;

  function dispatchAction(action, source, rawEvent) {
    if (!action) return false;
    const now = Date.now();
    if (source === "dom") {
      if (lastNativeAction === action && now - lastNativeAt < 160) {
        if (rawEvent) rawEvent.preventDefault();
        return true;
      }
      lastDomAction = action;
      lastDomAt = now;
    } else if (source === "native") {
      if (lastDomAction === action && now - lastDomAt < 160) {
        return true;
      }
      lastNativeAction = action;
      lastNativeAt = now;
    }

    const focused = document.activeElement;
    const typing = Xenon.keys.isTextInput(focused);

    if (typing && (action === "left" || action === "right" || action === "enter")) {
      return false;
    }

    if (action === "back") {
      if (rawEvent) rawEvent.preventDefault();
      if (typing) {
        focused.blur();
        return true;
      }
      if (activeView && typeof activeView.onBack === "function") {
        activeView.onBack();
      } else if (activeName !== "launcher") {
        navigate("launcher");
      }
      return true;
    }

    // Active view handles Red/Green/Blue and player keys first
    if (activeView && typeof activeView.onAction === "function" && activeView.onAction(action)) {
      if (rawEvent) rawEvent.preventDefault();
      return true;
    }

    // Virtual cursor mode (Xenon+) handles D-pad & Enter
    if (Xenon.cursor && Xenon.cursor.isEnabled()) {
      if (action === "left" || action === "right" || action === "up" || action === "down") {
        if (rawEvent) rawEvent.preventDefault();
        Xenon.cursor.move(action);
        return true;
      }
      if (action === "enter") {
        if (rawEvent) rawEvent.preventDefault();
        Xenon.cursor.click();
        return true;
      }
    }

    if (action === "left" || action === "right" || action === "up" || action === "down") {
      if (rawEvent) rawEvent.preventDefault();
      if (typing) focused.blur();
      Xenon.focus.move(action);
      return true;
    }

    if (action === "enter") {
      if (rawEvent) rawEvent.preventDefault();
      Xenon.focus.activate();
      return true;
    }

    return false;
  }

  function onKeyDown(e) {
    const action = Xenon.keys.normalizeAction(e);
    if (!action) return;
    dispatchAction(action, "dom", e);
  }

  Xenon.app = {
    navigate,
    restoreHub(progressUpdate) {
      if (progressUpdate && typeof progressUpdate === "object") {
        try {
          const rawActive = sessionStorage.getItem("xenon_active_media");
          if (rawActive) {
            const base = JSON.parse(rawActive);
            const next = {
              ...base,
              season: progressUpdate.season || base.season || 1,
              episode: progressUpdate.episode || base.episode || 1,
              progress: progressUpdate.progress != null ? progressUpdate.progress : base.progress || 0
            };
            if (progressUpdate.lastProvider) {
              const plugins = Xenon.extensions ? Xenon.extensions.getEnabledPlugins() : [];
              const found = plugins.find((p) => p.name === progressUpdate.lastProvider || p.id === progressUpdate.lastProvider);
              if (found) next.lastProvider = found.id;
            }
            Xenon.storage.saveHubProgress(next);
            sessionStorage.removeItem("xenon_active_media");
          }
        } catch (_) {}
      }
      let restore = null;
      try {
        const raw = sessionStorage.getItem("xenon_hub_return");
        if (raw) {
          sessionStorage.removeItem("xenon_hub_return");
          restore = JSON.parse(raw);
        }
      } catch (_) {}
      navigate("hub", restore ? { restore } : {});
    },
    handleNativeAction: (action) => dispatchAction(action, "native", null),
    getActiveView: () => activeName
  };

  document.addEventListener("DOMContentLoaded", () => {
    Xenon.focus.syncMouseFocus();
    window.addEventListener("keydown", onKeyDown, true);

    const auto = Xenon.storage.getSettings().autoLaunch;
    if (auto === "hub") {
      navigate("hub");
    } else if (typeof auto === "string" && auto.startsWith("addon:")) {
      const addon = Xenon.extensions.getAddonById(auto.slice(6));
      if (addon && addon.enabled !== false) {
        navigate("portal", { url: addon.url, zoom: addon.zoom, cursorMode: addon.cursorMode });
      } else {
        navigate("launcher");
      }
    } else {
      navigate("launcher");
    }
  });
})();
