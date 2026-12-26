/* Material 3 Expressive Settings — dynamic auto-open and player plugin order */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  function getAutoLaunchOptions() {
    const opts = [
      { value: "none", label: "Off (show launcher)", icon: "fa-solid fa-house" },
      { value: "hub", label: "Xenon+", icon: "fa-solid fa-clapperboard" }
    ];
    const addons = Xenon.extensions ? Xenon.extensions.getEnabledAddons() : [];
    addons.forEach((a) => {
      opts.push({
        value: `addon:${a.id}`,
        label: a.name,
        icon: a.kind === "tv" ? "fa-solid fa-tv" : "fa-solid fa-globe"
      });
    });
    return opts;
  }

  function makeSwitch(checked, onChange) {
    const btn = Xenon.dom.el("button", {
      class: "m3-switch",
      role: "switch",
      "aria-checked": String(Boolean(checked)),
      "data-focusable": true,
      onClick: () => {
        const next = btn.getAttribute("aria-checked") !== "true";
        btn.setAttribute("aria-checked", String(next));
        onChange(next);
      }
    });
    return btn;
  }

  function openAutoLaunchPopup(options, currentValue, triggerBtn, onSelect) {
    const { el, clear } = Xenon.dom;
    const modal = document.getElementById("modal-layer");
    clear(modal);
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");

    const close = () => {
      clear(modal);
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
      modal.onclick = null;
      if (triggerBtn) Xenon.focus.set(triggerBtn, false);
    };

    modal.onclick = (e) => { if (e.target === modal) close(); };

    const list = el("div", { class: "m3-dialog-list" }, options.map((opt) => {
      const isSelected = opt.value === currentValue;
      return el("button", {
        class: `m3-dialog-option ${isSelected ? "active" : ""}`,
        "data-focusable": true,
        onClick: () => {
          onSelect(opt);
          close();
        }
      }, [
        el("div", { class: "m3-dialog-option-left" }, [
          el("i", { class: opt.icon }),
          el("span", { text: opt.label })
        ]),
        isSelected ? el("i", { class: "fa-solid fa-check" }) : null
      ]);
    }));

    modal.appendChild(el("div", { class: "m3-dialog" }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: "Auto-open on launch" }),
        el("button", { class: "m3-icon-btn", "data-focusable": true, "aria-label": "Close", onClick: close }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      list
    ]));
    const activeOpt = list.querySelector(".m3-dialog-option.active") || list.querySelector("[data-focusable]");
    if (activeOpt) Xenon.focus.set(activeOpt, false);
  }

  Xenon.views.settings = {
    mount(container) {
      const { el, clear } = Xenon.dom;
      const state = Xenon.storage.getSettings();
      const autoOptions = getAutoLaunchOptions();

      const tmdbInput = el("input", {
        class: "m3-input",
        type: "password",
        "data-focusable": true,
        placeholder: "TMDB API key or access token",
        value: state.tmdbApiKey
      });

      let autoLaunchVal = autoOptions.some((o) => o.value === state.autoLaunch) ? state.autoLaunch : "none";
      const autoLaunchLabel = el("span", {
        text: (autoOptions.find((o) => o.value === autoLaunchVal) || autoOptions[0]).label
      });
      const autoLaunchBtn = el("button", {
        class: "m3-btn m3-btn-tonal m3-btn-sm",
        "data-focusable": true,
        onClick: () => {
          openAutoLaunchPopup(autoOptions, autoLaunchVal, autoLaunchBtn, (opt) => {
            autoLaunchVal = opt.value;
            autoLaunchLabel.textContent = opt.label;
          });
        }
      }, [autoLaunchLabel, el("i", { class: "fa-solid fa-chevron-down" })]);

      const timeoutInput = el("input", {
        class: "m3-input",
        type: "number",
        style: { maxWidth: "5.5rem", textAlign: "center" },
        "data-focusable": true,
        min: "4",
        max: "25",
        value: state.playerTimeoutSec
      });

      const hintSecInput = el("input", {
        class: "m3-input",
        type: "number",
        style: { maxWidth: "5.5rem", textAlign: "center" },
        "data-focusable": true,
        min: "0",
        max: "30",
        value: state.portalHintSec
      });

      let anilistVal = state.anilistEnabled;
      let autoVal = state.autoFallback;
      let bundleAutoCheckVal = Boolean(state.bundleAutoCheck);

      // Build ordered plugin list (Chromium 69 / Tizen 5.5 safe — no Object.fromEntries)
      const enabledPlugins = Xenon.extensions ? Xenon.extensions.getEnabledPlugins() : [];
      const pluginMap = {};
      enabledPlugins.forEach((p) => { pluginMap[p.id] = p; });
      let priority = (state.playerPriority || []).filter((id) => pluginMap[id]);
      enabledPlugins.forEach((p) => { if (priority.indexOf(p.id) < 0) priority.push(p.id); });

      const priorityBox = el("div", { class: "priority-list" });
      function renderPriority(focusId = null, focusDir = null) {
        clear(priorityBox);
        if (!priority.length) {
          priorityBox.appendChild(el("div", { class: "priority-item" }, [
            el("span", { style: { color: "var(--md-sys-color-on-surface-variant)", fontSize: "0.88rem" }, text: "No player plugins installed" }),
            el("button", {
              class: "m3-btn m3-btn-tonal m3-btn-sm",
              "data-focusable": true,
              onClick: () => Xenon.app.navigate("extensions")
            }, [el("i", { class: "fa-solid fa-puzzle-piece" }), "Addons & Plugins"])
          ]));
          return;
        }
        let targetBtn = null;
        priority.forEach((id, idx) => {
          const p = pluginMap[id];
          const upBtn = el("button", {
            class: "m3-btn m3-btn-tonal m3-btn-sm",
            "data-focusable": true,
            disabled: idx === 0,
            onClick: () => {
              if (idx === 0) return;
              [priority[idx - 1], priority[idx]] = [priority[idx], priority[idx - 1]];
              renderPriority(id, "up");
            }
          }, [el("i", { class: "fa-solid fa-chevron-up" })]);
          const downBtn = el("button", {
            class: "m3-btn m3-btn-tonal m3-btn-sm",
            "data-focusable": true,
            disabled: idx === priority.length - 1,
            onClick: () => {
              if (idx >= priority.length - 1) return;
              [priority[idx], priority[idx + 1]] = [priority[idx + 1], priority[idx]];
              renderPriority(id, "down");
            }
          }, [el("i", { class: "fa-solid fa-chevron-down" })]);
          if (focusId === id) {
            if (focusDir === "up") targetBtn = !upBtn.disabled ? upBtn : downBtn;
            else if (focusDir === "down") targetBtn = !downBtn.disabled ? downBtn : upBtn;
          }
          priorityBox.appendChild(el("div", { class: "priority-item" }, [
            el("div", { class: "priority-left" }, [
              el("span", { class: "priority-num", text: String(idx + 1) }),
              el("span", { text: p ? p.name : id })
            ]),
            el("div", { class: "priority-btns" }, [upBtn, downBtn])
          ]));
        });
        if (targetBtn) Xenon.focus.set(targetBtn, false);
      }
      renderPriority();

      function save() {
        const hintRawStr = hintSecInput.value.trim();
        const rawHint = hintRawStr === "" ? 10 : Number(hintRawStr);
        Xenon.storage.saveSettings({
          tmdbApiKey: tmdbInput.value.trim(),
          anilistEnabled: anilistVal,
          autoFallback: autoVal,
          bundleAutoCheck: bundleAutoCheckVal,
          autoLaunch: autoLaunchVal,
          playerTimeoutSec: Number(timeoutInput.value) || 8,
          portalHintSec: Number.isFinite(rawHint) ? Math.max(0, Math.min(30, rawHint)) : 10,
          playerPriority: [...priority]
        });
        Xenon.toast.show("Saved", "success", 1800);
      }

      const root = el("div", { class: "settings-view scroll-y" }, [
        el("div", { class: "settings-inner" }, [
          el("header", { class: "settings-header" }, [
            el("div", { class: "settings-header-left" }, [
              el("button", {
                class: "m3-icon-btn",
                "data-focusable": true,
                "aria-label": "Back",
                onClick: () => Xenon.app.navigate("launcher")
              }, [el("i", { class: "fa-solid fa-arrow-left" })]),
              el("h1", { text: "Settings" })
            ]),
            el("div", { style: { display: "flex", gap: "0.65rem" } }, [
              el("button", {
                class: "m3-btn m3-btn-tonal",
                "data-focusable": true,
                onClick: () => Xenon.app.navigate("extensions")
              }, [el("i", { class: "fa-solid fa-puzzle-piece" }), "Addons & Plugins"]),
              el("button", {
                class: "m3-btn m3-btn-filled",
                "data-focusable": true,
                onClick: save
              }, [el("i", { class: "fa-solid fa-check" }), "Save"])
            ])
          ]),

          el("div", { class: "settings-columns" }, [
            el("div", { class: "settings-col" }, [
              el("section", { class: "settings-group" }, [
                el("h2", { class: "settings-group-title", text: "Xenon+" }),
                el("div", { class: "settings-row stacked" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "TMDB Key" }),
                    el("span", { text: "Loads movies, series, and search results" })
                  ]),
                  tmdbInput
                ]),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Anime" }),
                    el("span", { text: "Show anime tab from AniList" })
                  ]),
                  makeSwitch(anilistVal, (v) => { anilistVal = v; })
                ])
              ]),

              el("section", { class: "settings-group" }, [
                el("h2", { class: "settings-group-title", text: "Startup" }),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Auto-open on launch" }),
                    el("span", { text: "Jump straight into one option on startup" })
                  ]),
                  autoLaunchBtn
                ]),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Color-key popup (seconds)" }),
                    el("span", { text: "0 to hide" })
                  ]),
                  hintSecInput
                ]),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Check bundles for updates" }),
                    el("span", { text: "Badge only — never auto-installs" })
                  ]),
                  makeSwitch(bundleAutoCheckVal, (v) => { bundleAutoCheckVal = v; })
                ])
              ]),

              el("section", { class: "settings-group" }, [
                el("h2", { class: "settings-group-title", text: "Library" }),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Clear continue watching" })
                  ]),
                  el("button", {
                    class: "m3-btn m3-btn-tonal m3-btn-sm",
                    "data-focusable": true,
                    onClick: () => {
                      Xenon.storage.clearHistory();
                      Xenon.toast.show("Cleared", "info", 1500);
                    }
                  }, [el("i", { class: "fa-solid fa-trash" }), "Clear"])
                ]),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Clear saved watchlist" })
                  ]),
                  el("button", {
                    class: "m3-btn m3-btn-tonal m3-btn-sm",
                    "data-focusable": true,
                    onClick: () => {
                      Xenon.storage.clearWatchlist();
                      Xenon.toast.show("Cleared", "info", 1500);
                    }
                  }, [el("i", { class: "fa-solid fa-trash" }), "Clear"])
                ])
              ])
            ]),

            el("div", { class: "settings-col" }, [
              el("section", { class: "settings-group" }, [
                el("h2", { class: "settings-group-title", text: "Playback" }),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Auto-select player" }),
                    el("span", { text: "Switch automatically if a player fails to load" })
                  ]),
                  makeSwitch(autoVal, (v) => { autoVal = v; })
                ]),
                el("div", { class: "settings-row" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Load timeout (seconds)" }),
                    el("span", { text: "Wait time before trying the next player" })
                  ]),
                  timeoutInput
                ]),
                el("div", { class: "settings-row stacked" }, [
                  el("div", { class: "settings-row-text" }, [
                    el("strong", { text: "Player order" })
                  ]),
                  priorityBox
                ])
              ])
            ])
          ])
        ])
      ]);

      container.appendChild(root);
      Xenon.focus.focusFirst(root);
    },

    onBack() {
      const modal = document.getElementById("modal-layer");
      if (modal && !modal.classList.contains("hidden")) {
        Xenon.dom.clear(modal);
        modal.classList.add("hidden");
        modal.setAttribute("aria-hidden", "true");
        modal.onclick = null;
        return;
      }
      Xenon.app.navigate("launcher");
    }
  };
})();
