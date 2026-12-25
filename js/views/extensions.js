/* Addons & Plugins Manager — bundle JSON only */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  function tagClass(tag) {
    const t = String(tag || "").toLowerCase();
    if (t === "free") return "ext-tag tag-free";
    if (t === "freemium") return "ext-tag tag-freemium";
    if (t === "paid") return "ext-tag tag-paid";
    if (t === "tv support") return "ext-tag tag-tv";
    if (t === "uses cursor") return "ext-tag tag-cursor";
    return "ext-tag";
  }

  function makeTagRow(item, isAddon) {
    const { el } = Xenon.dom;
    const raw = Array.isArray(item.tags) ? item.tags : [];
    const filtered = raw.filter((t) => !(isAddon && item.kind === "tv" && String(t).toLowerCase() === "uses cursor"));
    if (!filtered.length) return null;
    // Show key decision tags first, capped cleanly so rows stay compact on TV.
    const priority = ["paid", "freemium", "free", "tv support", "uses cursor"];
    const sorted = [...filtered].sort((a, b) => {
      const ia = priority.indexOf(String(a).toLowerCase());
      const ib = priority.indexOf(String(b).toLowerCase());
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).slice(0, 5);
    return el("div", { class: "ext-tags" }, sorted.map((t) => el("span", { class: tagClass(t), text: t })));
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

  function openBundlePicker(bundle, onInstalled) {
    const { el, clear } = Xenon.dom;
    const modal = document.getElementById("modal-layer");
    clear(modal);
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");

    const close = () => {
      clear(modal);
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
    };
    modal.onclick = (e) => { if (e.target === modal) close(); };

    const pickedAddons = new Set(bundle.addons.map((a) => a.id));
    const pickedPlugins = new Set(bundle.plugins.map((p) => p.id));

    const makeRow = (item, kindLabel, setRef) => {
      const checkEl = el("i", { class: "fa-solid fa-square-check" });
      const btn = el("button", {
        class: "m3-dialog-option active",
        "data-focusable": true,
        onClick: () => {
          if (setRef.has(item.id)) {
            setRef.delete(item.id);
            btn.classList.remove("active");
            checkEl.className = "fa-regular fa-square";
          } else {
            setRef.add(item.id);
            btn.classList.add("active");
            checkEl.className = "fa-solid fa-square-check";
          }
        }
      }, [
        el("div", { class: "m3-dialog-option-left" }, [
          el("i", { class: kindLabel === "Plugin" ? "fa-solid fa-circle-play" : (item.kind === "tv" ? "fa-solid fa-tv" : "fa-solid fa-globe") }),
          el("div", { class: "ext-option-meta" }, [
            el("span", { text: `${item.name}` }),
            item.description ? el("small", { class: "ext-option-desc", text: item.description }) : null,
            makeTagRow(item, kindLabel !== "Plugin")
          ])
        ]),
        checkEl
      ]);
      return btn;
    };

    const listWrap = el("div", { class: "m3-dialog-list scroll-y", style: { maxHeight: "22rem" } });
    if (bundle.addons.length) {
      listWrap.appendChild(el("div", { class: "settings-group-title", style: { padding: "0.4rem 0.2rem" }, text: "Addons (Launcher)" }));
      bundle.addons.forEach((a) => listWrap.appendChild(makeRow(a, a.kind === "tv" ? "TV" : "Page", pickedAddons)));
    }
    if (bundle.plugins.length) {
      listWrap.appendChild(el("div", { class: "settings-group-title", style: { padding: "0.6rem 0.2rem 0.4rem" }, text: "Plugins (Xenon+)" }));
      bundle.plugins.forEach((p) => listWrap.appendChild(makeRow(p, "Plugin", pickedPlugins)));
    }

    const installBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      onClick: async () => {
        const chosenA = bundle.addons.filter((a) => pickedAddons.has(a.id));
        const chosenP = bundle.plugins.filter((p) => pickedPlugins.has(p.id));
        if (!chosenA.length && !chosenP.length) {
          Xenon.toast.show("Select at least one item", "warning", 1800);
          return;
        }
        installBtn.disabled = true;
        installBtn.textContent = "Installing…";
        try {
          const stats = await Xenon.extensions.installSelectedFromBundle(chosenA, chosenP);
          close();
          Xenon.toast.show(`Installed ${stats.installedAddons} addon(s), ${stats.installedPlugins} plugin(s)`, "success", 2400);
          onInstalled();
        } catch (err) {
          installBtn.disabled = false;
          installBtn.textContent = "Install selected";
          Xenon.toast.show(err.message || "Install failed", "error", 3500);
        }
      }
    }, [el("i", { class: "fa-solid fa-download" }), "Install selected"]);

    modal.appendChild(el("div", { class: "m3-dialog", style: { width: "min(34rem, 92vw)" } }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: bundle.name }),
        el("button", { class: "m3-icon-btn", "data-focusable": true, "aria-label": "Close", onClick: close }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      bundle.description ? el("p", { style: { margin: "-0.4rem 0 0", color: "var(--md-sys-color-on-surface-variant)", fontSize: "0.88rem" }, text: bundle.description }) : null,
      listWrap,
      el("div", { style: { display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.3rem" } }, [
        el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: close }, ["Cancel"]),
        installBtn
      ])
    ]));
    Xenon.focus.set(installBtn, false);
  }

  Xenon.views.extensions = {
    mount(container) {
      const { el, clear } = Xenon.dom;

      const urlInput = el("input", {
        class: "m3-input",
        type: "text",
        "data-focusable": true,
        placeholder: "Paste a bundle.json URL"
      });

      const addonsList = el("div", { class: "priority-list" });
      const pluginsList = el("div", { class: "priority-list" });

      function renderLists() {
        clear(addonsList);
        clear(pluginsList);

        const addons = Xenon.extensions.getAddons();
        if (!addons.length) {
          addonsList.appendChild(el("div", { class: "settings-row" }, [
            el("div", { class: "settings-row-text" }, [
              el("strong", { text: "No addons installed" }),
              el("span", { text: "Add TV or web pages from a bundle" })
            ])
          ]));
        } else {
          addons.forEach((a) => {
            addonsList.appendChild(el("div", { class: "settings-row" }, [
              el("div", { class: "settings-row-text" }, [
                el("strong", { text: `${a.name}` }),
                el("span", { text: `${a.kind === "tv" ? "TV" : "Page"} · v${a.version}` }),
                makeTagRow(a, true)
              ]),
              el("div", { class: "priority-btns", style: { alignItems: "center", gap: "0.6rem" } }, [
                makeSwitch(a.enabled !== false, (v) => Xenon.extensions.setAddonEnabled(a.id, v)),
                el("button", {
                  class: "m3-btn m3-btn-tonal m3-btn-sm",
                  "data-focusable": true,
                  "aria-label": `Remove ${a.name}`,
                  onClick: () => {
                    Xenon.extensions.removeAddon(a.id);
                    renderLists();
                  }
                }, [el("i", { class: "fa-solid fa-trash" })])
              ])
            ]));
          });
        }

        const plugins = Xenon.extensions.getPlugins();
        if (!plugins.length) {
          pluginsList.appendChild(el("div", { class: "settings-row" }, [
            el("div", { class: "settings-row-text" }, [
              el("strong", { text: "No plugins installed" }),
              el("span", { text: "Add Xenon+ players from a bundle" })
            ])
          ]));
        } else {
          plugins.forEach((p) => {
            pluginsList.appendChild(el("div", { class: "settings-row" }, [
              el("div", { class: "settings-row-text" }, [
                el("strong", { text: `${p.name}` }),
                el("span", { text: `Player · v${p.version}` }),
                makeTagRow(p, false)
              ]),
              el("div", { class: "priority-btns", style: { alignItems: "center", gap: "0.6rem" } }, [
                makeSwitch(p.enabled !== false, (v) => Xenon.extensions.setPluginEnabled(p.id, v)),
                el("button", {
                  class: "m3-btn m3-btn-tonal m3-btn-sm",
                  "data-focusable": true,
                  "aria-label": `Remove ${p.name}`,
                  onClick: () => {
                    Xenon.extensions.removePlugin(p.id);
                    renderLists();
                  }
                }, [el("i", { class: "fa-solid fa-trash" })])
              ])
            ]));
          });
        }
      }

      const loadBtn = el("button", {
        class: "m3-btn m3-btn-filled",
        "data-focusable": true,
        onClick: async () => {
          const url = urlInput.value.trim();
          if (!url) return;
          loadBtn.disabled = true;
          try {
            const bundle = await Xenon.extensions.fetchBundle(url);
            loadBtn.disabled = false;
            openBundlePicker(bundle, renderLists);
          } catch (err) {
            loadBtn.disabled = false;
            Xenon.toast.show(err.message || "Invalid bundle JSON", "error", 3200);
          }
        }
      }, [el("i", { class: "fa-solid fa-plus" }), "Load"]);

      urlInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); loadBtn.click(); }
      });

      renderLists();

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
              el("h1", { text: "Addons & Plugins" })
            ])
          ]),

          el("section", { class: "settings-group" }, [
            el("h2", { class: "settings-group-title", text: "Add from bundle" }),
            el("div", { class: "settings-row stacked" }, [
              el("div", { class: "settings-row-text" }, [
                el("strong", { text: "Bundle JSON URL" }),
                el("span", { text: "Read the README for more info on addons, plugins, and where to find bundles." })
              ]),
              el("div", { style: { display: "flex", gap: "0.7rem", alignItems: "center" } }, [urlInput, loadBtn])
            ])
          ]),

          el("div", { class: "settings-columns" }, [
            el("section", { class: "settings-group" }, [
              el("h2", { class: "settings-group-title", text: "Addons" }),
              addonsList
            ]),
            el("section", { class: "settings-group" }, [
              el("h2", { class: "settings-group-title", text: "Plugins" }),
              pluginsList
            ])
          ])
        ])
      ]);

      container.appendChild(root);
      Xenon.focus.set(urlInput, false);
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
