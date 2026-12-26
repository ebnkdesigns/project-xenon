/* Material 3 Expressive Launcher — dynamic addon tiles + Xenon+ */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  let clockTimer = null;

  const CAT_HEAD_SVG = `<svg class="tile-icon-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.2 3.2c.6-.2 1.3.1 1.7.6L9.4 7h5.2l2.5-3.2c.4-.5 1.1-.8 1.7-.6.6.2 1 .8 1 1.4v7.9c0 4.4-3.5 7.9-7.8 7.9S4.2 16.9 4.2 12.5V4.6c0-.6.4-1.2 1-1.4zM9 12.4a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm6 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm-4.1 3.7c.6.6 1.6.6 2.2 0 .2-.2.6-.1.6.2 0 .9-.8 1.5-1.7 1.5s-1.7-.6-1.7-1.5c0-.3.4-.4.6-.2z"/></svg>`;

  function formatClock() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function applyAddonTheme(tileEl, addon) {
    let theme = null;
    if (addon && addon.color && Xenon.extensions && typeof Xenon.extensions.deriveThemeFromColor === "function") {
      // Always derive clean M3 palette from single brand color (prevents stale saved themes overriding it).
      theme = Xenon.extensions.deriveThemeFromColor(addon.color);
    } else if (addon && addon.theme) {
      theme = addon.theme;
    }
    if (!theme) return;
    if (theme.bg) tileEl.style.setProperty("--tile-bg", theme.bg);
    if (theme.fg) tileEl.style.setProperty("--tile-fg", theme.fg);
    if (theme.sub) tileEl.style.setProperty("--tile-sub", theme.sub);
    if (theme.chipBg) tileEl.style.setProperty("--tile-chip-bg", theme.chipBg);
    if (theme.chipFg) tileEl.style.setProperty("--tile-chip-fg", theme.chipFg);
    if (theme.ring) tileEl.style.setProperty("--tile-ring", theme.ring);
  }

  Xenon.views.launcher = {
    mount(container) {
      const { el } = Xenon.dom;
      const clockEl = el("div", { class: "clock-pill", text: formatClock() });
      const addons = Xenon.extensions ? Xenon.extensions.getEnabledAddons() : [];

      const tileEls = [];

      // Always show Xenon+ featured tile
      tileEls.push(el("button", {
        class: "m3-tile featured",
        "data-focusable": true,
        "data-tile": "cinema",
        onClick: () => Xenon.app.navigate("hub")
      }, [
        el("div", { class: "tile-shape" }),
        el("div", { class: "tile-shape-2" }),
        el("div", { class: "tile-top" }, [
          el("div", { class: "tile-icon" }, [el("i", { class: "fa-solid fa-clapperboard" })]),
          el("div", { class: "tile-arrow" }, [el("i", { class: "fa-solid fa-chevron-right" })])
        ]),
        el("div", { class: "tile-text" }, [
          el("img", { class: "tile-wordmark", src: "assets/xenonplus-wordmark.svg", alt: "Xenon+" }),
          el("span", { text: "Seems familiar, doesn't it?" })
        ])
      ]));

      if (!addons.length) {
        tileEls.push(el("button", {
          class: "m3-tile add-addons-tile",
          "data-focusable": true,
          "data-tile": "add-addons",
          style: { gridColumn: "2 / span 2", gridRow: "1 / span 2" },
          onClick: () => Xenon.app.navigate("extensions")
        }, [
          el("div", { class: "tile-shape" }),
          el("div", { class: "tile-top" }, [
            el("div", { class: "tile-icon" }, [el("i", { class: "fa-solid fa-puzzle-piece" })]),
            el("div", { class: "tile-arrow" }, [el("i", { class: "fa-solid fa-plus" })])
          ]),
          el("div", { class: "tile-text" }, [
            el("h2", { text: "Addons & Plugins" }),
            el("span", { text: "Load a bundle to add portals and Xenon+ players" })
          ])
        ]));
      } else {
        addons.forEach((addon, idx) => {
          const isWide = addons.length === 1 || (addons.length === 3 && idx === 2);
          const spanBoth = addons.length === 1;
          let iconNode;
          if (addon.iconUrl) {
            const safeCssUrl = `url("${String(addon.iconUrl).replace(/"/g, "%22")}")`;
            const mask = el("span", { class: "tile-icon-mask", "aria-hidden": "true" });
            mask.style.setProperty("--icon-mask-url", safeCssUrl);
            const wrap = el("div", { class: "tile-icon" }, [mask]);
            // Probe load so offline / broken URLs fall back cleanly to the Font Awesome icon.
            const probe = new Image();
            probe.onerror = () => {
              Xenon.dom.clear(wrap);
              wrap.appendChild(el("i", { class: addon.icon || "fa-solid fa-tv" }));
            };
            probe.src = addon.iconUrl;
            iconNode = wrap;
          } else if (addon.icon === "cat-head") {
            iconNode = el("div", { class: "tile-icon", html: CAT_HEAD_SVG });
          } else {
            iconNode = el("div", { class: "tile-icon" }, [el("i", { class: addon.icon || "fa-solid fa-tv" })]);
          }

          const tile = el("button", {
            class: `m3-tile ${isWide ? "wide" : ""}`,
            "data-focusable": true,
            "data-tile": addon.id,
            style: spanBoth ? { gridColumn: "2 / span 2", gridRow: "1 / span 2" } : (addons.length === 2 ? { gridColumn: "2 / span 2" } : null),
            onClick: () => Xenon.app.navigate("portal", {
              url: addon.url,
              zoom: addon.zoom || 1,
              cursorMode: addon.cursorMode || "off"
            })
          }, [
            el("div", { class: "tile-shape" }),
            el("div", { class: "tile-shape-2" }),
            el("div", { class: "tile-top" }, [
              iconNode,
              el("div", { class: "tile-arrow" }, [el("i", { class: "fa-solid fa-chevron-right" })])
            ]),
            el("div", { class: "tile-text" }, [
              el("h2", { text: addon.name }),
              el("span", { text: addon.sub || (addon.kind === "tv" ? "TV Portal" : "Web Page") })
            ])
          ]);
          applyAddonTheme(tile, addon);
          tileEls.push(tile);
        });
      }

      const bentoClass = addons.length > 3 ? "launcher-bento launcher-bento-many" : "launcher-bento";

      const addonBtn = el("button", {
        class: "m3-icon-btn",
        "data-focusable": true,
        "aria-label": "Addons & Plugins",
        onClick: () => Xenon.app.navigate("extensions")
      }, [el("i", { class: "fa-solid fa-puzzle-piece" })]);

      function renderAddonBadge() {
        const prev = addonBtn.querySelector(".badge-pill, .badge-dot");
        if (prev) prev.remove();
        const count = Xenon.extensions && typeof Xenon.extensions.getPendingUpdatesCount === "function"
          ? Xenon.extensions.getPendingUpdatesCount()
          : 0;
        if (count > 0) {
          addonBtn.appendChild(el("span", { class: "badge-pill", text: String(count > 9 ? "9+" : count) }));
        }
      }
      renderAddonBadge();

      const root = el("div", { class: "launcher" }, [
        el("header", { class: "launcher-top" }, [
          el("div", { class: "launcher-brand" }, [
            el("div", { class: "launcher-logo" }, [el("img", { src: "assets/icon.png", alt: "Xenon" })]),
            el("div", { class: "launcher-wordmark", text: "Xenon" })
          ]),
          el("div", { class: "launcher-top-right" }, [
            clockEl,
            addonBtn,
            el("button", {
              class: "m3-icon-btn",
              "data-focusable": true,
              "aria-label": "Settings",
              onClick: () => Xenon.app.navigate("settings")
            }, [el("i", { class: "fa-solid fa-gear" })])
          ])
        ]),
        el("main", { class: bentoClass }, tileEls)
      ]);

      container.appendChild(root);

      clearInterval(clockTimer);
      clockTimer = setInterval(() => { clockEl.textContent = formatClock(); }, 15000);

      // Opt-in silent bundle update check (never auto-installs anything)
      if (Xenon.storage.getSettings().bundleAutoCheck && Xenon.extensions && typeof Xenon.extensions.checkForBundleUpdates === "function") {
        Xenon.extensions.checkForBundleUpdates().then(() => {
          if (addonBtn.isConnected) renderAddonBadge();
        }).catch(() => {});
      }

      Xenon.focus.set(root.querySelector('[data-tile="cinema"]'), false);
    },

    unmount() {
      clearInterval(clockTimer);
      clockTimer = null;
    },

    onBack() {
      Xenon.keys.exitApp();
    }
  };
})();
