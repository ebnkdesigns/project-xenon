/* Addons & Plugins Manager — bundle JSON only (add / update / edit / remove) */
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

  function formatTagLabel(tag) {
    const t = String(tag || "").trim().toLowerCase();
    if (t === "tv support") return "TV Support";
    if (t === "uses cursor") return "Uses Cursor";
    if (t === "free") return "Free";
    if (t === "freemium") return "Freemium";
    if (t === "paid") return "Paid";
    return t.replace(/\btv\b/g, "TV").replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function makeTagRow(item, isAddon) {
    const { el } = Xenon.dom;
    const raw = Array.isArray(item.tags) ? item.tags : [];
    const filtered = raw.filter((t) => !(isAddon && item.kind === "tv" && String(t).toLowerCase() === "uses cursor"));
    if (!filtered.length) return null;
    const priority = ["paid", "freemium", "free", "tv support", "uses cursor"];
    const sorted = [...filtered].sort((a, b) => {
      const ia = priority.indexOf(String(a).toLowerCase());
      const ib = priority.indexOf(String(b).toLowerCase());
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }).slice(0, 5);
    return el("div", { class: "ext-tags" }, sorted.map((t) => el("span", { class: tagClass(t), text: formatTagLabel(t) })));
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

  function closeModal() {
    const modal = document.getElementById("modal-layer");
    if (!modal) return;
    Xenon.dom.clear(modal);
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
    modal.onclick = null;
  }

  function openModalCard(cardEl) {
    const modal = document.getElementById("modal-layer");
    Xenon.dom.clear(modal);
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.appendChild(cardEl);
  }

  function openBundlePicker(bundle, onInstalled, preselectedAddons = null, preselectedPlugins = null, isManagingExisting = false) {
    const { el } = Xenon.dom;

    const pickedAddons = new Set(preselectedAddons || bundle.addons.map((a) => a.id));
    const pickedPlugins = new Set(preselectedPlugins || bundle.plugins.map((p) => p.id));

    const makeRow = (item, kindLabel, setRef) => {
      const active = setRef.has(item.id);
      const checkEl = el("i", { class: active ? "fa-solid fa-square-check" : "fa-regular fa-square" });
      const btn = el("button", {
        class: `m3-dialog-option${active ? " active" : ""}`,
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
          const stats = await Xenon.extensions.installSelectedFromBundle(chosenA, chosenP, {
            id: bundle.id,
            name: bundle.name,
            url: bundle.url,
            version: bundle.version,
            description: bundle.description,
            knownAddonIds: bundle.addons.map((a) => a.id),
            knownPluginIds: bundle.plugins.map((p) => p.id),
            pendingNewIds: []
          }, { replaceSelection: isManagingExisting });
          closeModal();
          Xenon.toast.show(`Saved ${stats.installedAddons} addon(s), ${stats.installedPlugins} plugin(s)`, "success", 2400);
          onInstalled();
        } catch (err) {
          installBtn.disabled = false;
          installBtn.textContent = "Install selected";
          Xenon.toast.show(err.message || "Install failed", "error", 3500);
        }
      }
    }, [el("i", { class: "fa-solid fa-download" }), "Install selected"]);

    openModalCard(el("div", { class: "m3-dialog", style: { width: "min(36rem, 92vw)" } }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: bundle.version ? `${bundle.name} · v${bundle.version}` : bundle.name }),
        el("button", { class: "m3-icon-btn", "data-focusable": true, "aria-label": "Close", onClick: closeModal }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      bundle.description ? el("p", { style: { margin: "-0.4rem 0 0", color: "var(--md-sys-color-on-surface-variant)", fontSize: "0.88rem" }, text: bundle.description }) : null,
      listWrap,
      el("div", { style: { display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.3rem" } }, [
        el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: closeModal }, ["Cancel"]),
        installBtn
      ])
    ]));
    Xenon.focus.set(installBtn, false);
  }

  function openEditBundleDialog(bundle, onUpdated) {
    const { el } = Xenon.dom;

    const nameInput = el("input", {
      class: "m3-input",
      type: "text",
      "data-focusable": true,
      value: bundle.name || "",
      placeholder: "Bundle name"
    });
    const urlInput = el("input", {
      class: "m3-input",
      type: "text",
      "data-focusable": true,
      value: bundle.url || "",
      placeholder: "https://.../bundle.json"
    });

    const saveBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      onClick: () => {
        try {
          Xenon.extensions.editBundle(bundle.id, { name: nameInput.value, url: urlInput.value });
          closeModal();
          Xenon.toast.show("Bundle updated", "success", 1800);
          onUpdated();
        } catch (err) {
          Xenon.toast.show(err.message || "Could not save bundle", "error", 2800);
        }
      }
    }, [el("i", { class: "fa-solid fa-check" }), "Save"]);

    const manageBtn = el("button", {
      class: "m3-btn m3-btn-tonal",
      "data-focusable": true,
      onClick: async () => {
        manageBtn.disabled = true;
        try {
          Xenon.extensions.editBundle(bundle.id, { name: nameInput.value, url: urlInput.value });
          const fetched = await Xenon.extensions.fetchBundle(urlInput.value);
          fetched.id = bundle.id;
          fetched.name = nameInput.value.trim() || fetched.name;
          openBundlePicker(fetched, onUpdated, bundle.addonIds || [], bundle.pluginIds || [], true);
        } catch (err) {
          manageBtn.disabled = false;
          Xenon.toast.show(err.message || "Failed to load bundle", "error", 3200);
        }
      }
    }, [el("i", { class: "fa-solid fa-list-check" }), "Manage items"]);

    openModalCard(el("div", { class: "m3-dialog", style: { width: "min(34rem, 92vw)" } }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: "Edit Bundle" }),
        el("button", { class: "m3-icon-btn", "data-focusable": true, "aria-label": "Close", onClick: closeModal }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      el("div", { class: "settings-row stacked" }, [
        el("strong", { style: { fontSize: "0.86rem" }, text: "Name" }),
        nameInput
      ]),
      el("div", { class: "settings-row stacked" }, [
        el("strong", { style: { fontSize: "0.86rem" }, text: "Bundle JSON URL" }),
        urlInput
      ]),
      el("div", { style: { display: "flex", justifyContent: "space-between", gap: "0.6rem", flexWrap: "wrap" } }, [
        manageBtn,
        el("div", { style: { display: "flex", gap: "0.5rem" } }, [
          el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: closeModal }, ["Cancel"]),
          saveBtn
        ])
      ])
    ]));
    Xenon.focus.set(nameInput, false);
  }

  function openRemoveBundleDialog(bundle, onRemoved) {
    const { el } = Xenon.dom;
    const cancelBtn = el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: closeModal }, ["Cancel"]);
    const keepBtn = el("button", {
      class: "m3-btn m3-btn-outlined",
      "data-focusable": true,
      onClick: () => {
        Xenon.extensions.removeBundle(bundle.id, false);
        closeModal();
        Xenon.toast.show("Bundle removed (items kept)", "info", 2000);
        onRemoved();
      }
    }, ["Keep items"]);
    const removeAllBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      style: { background: "var(--md-sys-color-error-container)", color: "var(--md-sys-color-on-error-container)" },
      onClick: () => {
        const stats = Xenon.extensions.removeBundle(bundle.id, true);
        closeModal();
        Xenon.toast.show(`Removed bundle, ${stats.removedAddons} addon(s), ${stats.removedPlugins} plugin(s)`, "info", 2400);
        onRemoved();
      }
    }, [el("i", { class: "fa-solid fa-trash" }), "Remove all"]);

    openModalCard(el("div", { class: "m3-dialog", style: { width: "min(30rem, 92vw)" } }, [
      el("div", { class: "m3-dialog-header" }, [
        el("h3", { text: `Remove ${bundle.name}?` }),
        el("button", { class: "m3-icon-btn", "data-focusable": true, "aria-label": "Close", onClick: closeModal }, [el("i", { class: "fa-solid fa-xmark" })])
      ]),
      el("p", {
        style: { margin: "-0.3rem 0 0.2rem", color: "var(--md-sys-color-on-surface-variant)", fontSize: "0.9rem", lineHeight: "1.45" },
        text: "You can remove only the bundle entry or also delete every addon and plugin installed from it."
      }),
      el("div", { style: { display: "flex", justifyContent: "flex-end", gap: "0.55rem", flexWrap: "wrap" } }, [
        cancelBtn,
        keepBtn,
        removeAllBtn
      ])
    ]));
    Xenon.focus.set(cancelBtn, false);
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

      const bundlesList = el("div", { class: "priority-list" });
      const addonsList = el("div", { class: "priority-list" });
      const pluginsList = el("div", { class: "priority-list" });

      function renderLists() {
        clear(bundlesList);
        clear(addonsList);
        clear(pluginsList);

        const bundles = Xenon.extensions.getBundles();
        if (!bundles.length) {
          bundlesList.appendChild(el("div", { class: "settings-row" }, [
            el("div", { class: "settings-row-text" }, [
              el("strong", { text: "No bundles saved" }),
              el("span", { text: "Load a bundle.json URL above to manage and update it here" })
            ])
          ]));
        } else {
          bundles.forEach((b) => {
            const countA = (b.addonIds || []).length;
            const countP = (b.pluginIds || []).length;
            const newCount = Array.isArray(b.pendingNewIds) ? b.pendingNewIds.length : 0;
            const hasVersionUpdate = Boolean(b.updateAvailable && b.latestVersion && b.latestVersion !== b.version);
            const updateBtn = el("button", {
              class: "m3-btn m3-btn-tonal m3-btn-sm",
              "data-focusable": true,
              "aria-label": `Update ${b.name}`,
              onClick: async () => {
                updateBtn.disabled = true;
                try {
                  const res = await Xenon.extensions.updateBundle(b.id);
                  if (res.pendingNewCount > 0) {
                    Xenon.toast.show(
                      `Updated ${b.name}. ${res.pendingNewCount} new source(s) available — edit bundle to enable.`,
                      "warning",
                      4800
                    );
                  } else {
                    Xenon.toast.show(
                      `Updated ${b.name}: ${res.installedAddons} addon(s), ${res.installedPlugins} plugin(s)`,
                      "success",
                      2400
                    );
                  }
                  renderLists();
                } catch (err) {
                  updateBtn.disabled = false;
                  Xenon.toast.show(err.message || "Update failed", "error", 3200);
                }
              }
            }, [el("i", { class: "fa-solid fa-rotate" }), "Update"]);

            bundlesList.appendChild(el("div", { class: "settings-row" }, [
              el("div", { class: "settings-row-text", style: { minWidth: "0", flex: "1" } }, [
                el("div", { style: { display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" } }, [
                  el("strong", { text: b.version ? `${b.name} · v${b.version}` : b.name }),
                  hasVersionUpdate ? el("span", { class: "ext-tag tag-tv", text: `v${b.latestVersion} available` }) : null,
                  newCount > 0 ? el("span", { class: "ext-tag tag-freemium", text: `${newCount} new` }) : null
                ]),
                el("span", { text: `${countA} addon(s) · ${countP} plugin(s)` }),
                el("span", { style: { fontSize: "0.76rem", opacity: "0.75", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: b.url })
              ]),
              el("div", { class: "priority-btns", style: { alignItems: "center", gap: "0.45rem", flexShrink: "0" } }, [
                updateBtn,
                el("button", {
                  class: "m3-btn m3-btn-tonal m3-btn-sm",
                  "data-focusable": true,
                  "aria-label": `Edit ${b.name}`,
                  onClick: () => openEditBundleDialog(b, renderLists)
                }, [el("i", { class: "fa-solid fa-pen" })]),
                el("button", {
                  class: "m3-btn m3-btn-tonal m3-btn-sm",
                  "data-focusable": true,
                  "aria-label": `Remove ${b.name}`,
                  onClick: () => openRemoveBundleDialog(b, renderLists)
                }, [el("i", { class: "fa-solid fa-trash" })])
              ])
            ]));
          });
        }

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

          el("section", { class: "settings-group" }, [
            el("h2", { class: "settings-group-title", text: "Bundles" }),
            bundlesList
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
        closeModal();
        return;
      }
      Xenon.app.navigate("launcher");
    }
  };
})();
