/* Material 3 Expressive Settings — 2-column layout, includes auto-open on launch */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  const PLAYER_LABELS = {
    vidarium: "Vidarium",
    vidy: "Vidy",
    cinelite: "CineLite"
  };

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

  const AUTO_LAUNCH_OPTIONS = [
    { value: "none", label: "Off (show launcher)", icon: "fa-solid fa-house" },
    { value: "hub", label: "Xenon+", icon: "fa-solid fa-clapperboard" },
    { value: "catflix", label: "Catflix", icon: "fa-solid fa-paw" },
    { value: "atlantic", label: "Atlantic", icon: "fa-solid fa-water" },
    { value: "cuebox", label: "CueBox", icon: "fa-solid fa-cube" }
  ];

  function openAutoLaunchPopup(currentValue, triggerBtn, onSelect) {
    const { el, clear } = Xenon.dom;
    const modal = document.getElementById("modal-layer");
    clear(modal);
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");

    const close = () => {
      clear(modal);
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
      if (triggerBtn) Xenon.focus.set(triggerBtn, false);
    };

    modal.onclick = (e) => { if (e.target === modal) close(); };

    const list = el("div", { class: "m3-dialog-list" }, AUTO_LAUNCH_OPTIONS.map((opt) => {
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

    const dialog = el("div", { class: "m3-dialog" }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: "Auto-open on launch" }),
        el("button", {
          class: "m3-icon-btn",
          "data-focusable": true,
          "aria-label": "Close",
          onClick: close
        }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      list
    ]);

    modal.appendChild(dialog);
    const activeOpt = list.querySelector(".m3-dialog-option.active") || list.querySelector("[data-focusable]");
    if (activeOpt) Xenon.focus.set(activeOpt, false);
  }

  Xenon.views.settings = {
    mount(container) {
      const { el, clear } = Xenon.dom;
      const state = Xenon.storage.getSettings();

      const tmdbInput = el("input", {
        class: "m3-input",
        type: "password",
        "data-focusable": true,
        placeholder: "TMDB API key or access token",
        value: state.tmdbApiKey
      });

      let autoLaunchVal = state.autoLaunch || "none";
      const autoLaunchLabel = el("span", {
        text: (AUTO_LAUNCH_OPTIONS.find((o) => o.value === autoLaunchVal) || AUTO_LAUNCH_OPTIONS[0]).label
      });
      const autoLaunchBtn = el("button", {
        class: "m3-btn m3-btn-tonal m3-btn-sm",
        "data-focusable": true,
        onClick: () => {
          openAutoLaunchPopup(autoLaunchVal, autoLaunchBtn, (opt) => {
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
      let priority = [...state.playerPriority];

      const priorityBox = el("div", { class: "priority-list" });
      function renderPriority() {
        clear(priorityBox);
        priority.forEach((id, idx) => {
          priorityBox.appendChild(el("div", { class: "priority-item" }, [
            el("div", { class: "priority-left" }, [
              el("span", { class: "priority-num", text: String(idx + 1) }),
              el("span", { text: PLAYER_LABELS[id] || id })
            ]),
            el("div", { class: "priority-btns" }, [
              el("button", {
                class: "m3-btn m3-btn-tonal m3-btn-sm",
                "data-focusable": true,
                disabled: idx === 0,
                onClick: () => {
                  if (idx === 0) return;
                  [priority[idx - 1], priority[idx]] = [priority[idx], priority[idx - 1]];
                  renderPriority();
                }
              }, [el("i", { class: "fa-solid fa-chevron-up" })]),
              el("button", {
                class: "m3-btn m3-btn-tonal m3-btn-sm",
                "data-focusable": true,
                disabled: idx === priority.length - 1,
                onClick: () => {
                  if (idx >= priority.length - 1) return;
                  [priority[idx], priority[idx + 1]] = [priority[idx + 1], priority[idx]];
                  renderPriority();
                }
              }, [el("i", { class: "fa-solid fa-chevron-down" })])
            ])
          ]));
        });
      }
      renderPriority();

      function save() {
        const rawHint = Number(hintSecInput.value);
        Xenon.storage.saveSettings({
          tmdbApiKey: tmdbInput.value.trim(),
          anilistEnabled: anilistVal,
          autoFallback: autoVal,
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
            el("button", {
              class: "m3-btn m3-btn-filled",
              "data-focusable": true,
              onClick: save
            }, [el("i", { class: "fa-solid fa-check" }), "Save"])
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
        return;
      }
      Xenon.app.navigate("launcher");
    }
  };
})();
