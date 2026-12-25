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

  function onKeyDown(e) {
    const action = Xenon.keys.normalizeAction(e);
    if (!action) return;

    const focused = document.activeElement;
    const typing = Xenon.keys.isTextInput(focused);

    if (typing && (action === "left" || action === "right" || action === "enter")) {
      return;
    }

    if (action === "back") {
      e.preventDefault();
      if (typing) {
        focused.blur();
        return;
      }
      if (activeView && typeof activeView.onBack === "function") {
        activeView.onBack();
      } else if (activeName !== "launcher") {
        navigate("launcher");
      }
      return;
    }

    // Active view handles Red/Green/Blue and player keys first
    if (activeView && typeof activeView.onAction === "function" && activeView.onAction(action)) {
      e.preventDefault();
      return;
    }

    // Virtual cursor mode (Xenon+) handles D-pad & Enter
    if (Xenon.cursor && Xenon.cursor.isEnabled()) {
      if (action === "left" || action === "right" || action === "up" || action === "down") {
        e.preventDefault();
        Xenon.cursor.move(action);
        return;
      }
      if (action === "enter") {
        e.preventDefault();
        Xenon.cursor.click();
        return;
      }
    }

    if (action === "left" || action === "right" || action === "up" || action === "down") {
      e.preventDefault();
      if (typing) focused.blur();
      Xenon.focus.move(action);
      return;
    }

    if (action === "enter") {
      e.preventDefault();
      Xenon.focus.activate();
    }
  }

  Xenon.app = {
    navigate,
    getActiveView: () => activeName
  };

  document.addEventListener("DOMContentLoaded", () => {
    Xenon.keys.init();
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
