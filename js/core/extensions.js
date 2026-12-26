/* Extensions Manager — bundle.json only (Addons = portals, Plugins = Xenon+ players) */
window.Xenon = window.Xenon || {};

(function () {
  const KEY_ADDONS = "xenon_addons_v1";
  const KEY_PLUGINS = "xenon_plugins_v1";
  const KEY_BUNDLES = "xenon_bundles_v1";

  function readList(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (_) {}
  }

  function withCacheBust(url) {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}_=${Date.now()}`;
  }

  function resolveUrl(relOrAbs, baseUrl) {
    try { return new URL(relOrAbs, baseUrl).href; } catch (_) { return relOrAbs; }
  }

  function isValidHttpUrl(u) {
    try {
      const parsed = new URL(u);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function normalizeTags(rawTags, opts = {}) {
    const out = [];
    const seen = new Set();
    const add = (t) => {
      const clean = String(t || "").trim().toLowerCase();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      out.push(clean);
    };

    const tier = String(opts.tier || "").trim().toLowerCase();
    if (tier === "free" || tier === "freemium" || tier === "paid") add(tier);

    const isTv = opts.kind === "tv";
    if (isTv) add("tv support");
    else if (opts.kind === "page" && opts.cursorMode === "on") add("uses cursor");

    if (Array.isArray(rawTags)) {
      for (const t of rawTags) {
        const low = String(t || "").trim().toLowerCase();
        // Never tag TV-supporting addons with "uses cursor"
        if (isTv && low === "uses cursor") continue;
        add(low);
      }
    }
    return out;
  }

  function normalizeColor(c) {
    if (typeof c !== "string") return "";
    const trimmed = c.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase();
    }
    return "";
  }

  function hexToHsl(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function deriveThemeFromColor(hex, overrides) {
    const seed = normalizeColor(hex);
    if (!seed) return overrides && typeof overrides === "object" ? overrides : null;
    const { h, s } = hexToHsl(seed);
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
    const isWarm = h >= 20 && h <= 65;
    const bgSat = isWarm ? clamp(s, 58, 86) : clamp(s, 36, 70);
    const chipSat = clamp(s, 45, 92);
    const generated = {
      color: seed,
      bg: `linear-gradient(145deg, hsl(${h} ${bgSat}% 24%) 0%, hsl(${h} ${clamp(bgSat - 4, 30, 80)}% 11%) 100%)`,
      fg: `hsl(${h} ${clamp(s, 12, 35)}% 96%)`,
      sub: `hsl(${h} ${clamp(s, 35, 76)}% 80%)`,
      chipBg: `hsl(${h} ${chipSat}% 85%)`,
      chipFg: `hsl(${h} ${clamp(chipSat, 55, 90)}% 16%)`,
      ring: `hsl(${h} ${clamp(s, 65, 96)}% 66%)`
    };
    return overrides && typeof overrides === "object" ? { ...generated, ...overrides } : generated;
  }

  function normalizeAddon(data, sourceUrl, bundleId) {
    if (!data || typeof data !== "object" || data.type !== "addon" || !data.id || !data.name || !isValidHttpUrl(data.url)) {
      throw new Error("Invalid addon JSON");
    }
    const kind = data.kind === "tv" ? "tv" : "page";
    const mode = data.cursorMode === "on" || data.cursorMode === "outside-tv" ? data.cursorMode : "off";
    const tier = data.tier === "paid" || data.tier === "freemium" || data.tier === "free" ? data.tier : "";
    const resolvedIconUrl = data.iconUrl ? resolveUrl(String(data.iconUrl), sourceUrl) : "";
    const seedColor = normalizeColor(data.color || (data.theme && data.theme.color) || "");
    const rawTheme = data.theme && typeof data.theme === "object" ? data.theme : null;
    // When a single brand color is provided, derive the full Material 3 tonal palette cleanly.
    const theme = seedColor ? deriveThemeFromColor(seedColor) : rawTheme;
    return {
      id: String(data.id),
      name: String(data.name),
      sub: String(data.sub || ""),
      description: String(data.description || data.sub || ""),
      kind,
      version: String(data.version || "1.0.0"),
      author: data.author ? String(data.author) : "",
      homepage: data.homepage && isValidHttpUrl(data.homepage) ? String(data.homepage) : "",
      url: String(data.url),
      zoom: Number(data.zoom) > 0 ? Number(data.zoom) : 1,
      cursorMode: mode,
      icon: String(data.icon || "fa-solid fa-globe"),
      iconUrl: isValidHttpUrl(resolvedIconUrl) ? resolvedIconUrl : "",
      color: seedColor,
      tier,
      tags: normalizeTags(data.tags, { kind, cursorMode: mode, tier }),
      languages: Array.isArray(data.languages) ? data.languages.map(String) : [],
      regions: Array.isArray(data.regions) ? data.regions.map(String) : [],
      features: Array.isArray(data.features) ? data.features.map(String) : [],
      requiresAccount: Boolean(data.requiresAccount),
      notes: data.notes ? String(data.notes) : "",
      updatedAt: data.updatedAt ? String(data.updatedAt) : "",
      theme,
      sourceUrl,
      bundleId: bundleId || "",
      enabled: true
    };
  }

  function normalizePlugin(data, sourceUrl, bundleId) {
    if (!data || typeof data !== "object" || data.type !== "plugin" || !data.id || !data.name) {
      throw new Error("Invalid plugin JSON");
    }
    if (!data.movie && !data.tv && !data.anime) {
      throw new Error("Plugin must provide at least one route template");
    }
    const tier = data.tier === "paid" || data.tier === "freemium" || data.tier === "free" ? data.tier : "free";
    return {
      id: String(data.id),
      name: String(data.name),
      description: String(data.description || ""),
      version: String(data.version || "1.0.0"),
      author: data.author ? String(data.author) : "",
      homepage: data.homepage && isValidHttpUrl(data.homepage) ? String(data.homepage) : "",
      origins: Array.isArray(data.origins) ? data.origins.map(String) : [],
      allow: String(data.allow || "autoplay *; fullscreen *; encrypted-media; picture-in-picture"),
      protocol: data.protocol === "event-v1" || data.protocol === "json-v1" ? data.protocol : "none",
      supportsAnime: Boolean(data.supportsAnime && data.anime),
      movie: data.movie ? String(data.movie) : "",
      tv: data.tv ? String(data.tv) : "",
      anime: data.anime ? String(data.anime) : "",
      progressParam: data.progressParam ? String(data.progressParam) : "",
      tier,
      tags: normalizeTags(data.tags, { tier }),
      features: Array.isArray(data.features) ? data.features.map(String) : [],
      languages: Array.isArray(data.languages) ? data.languages.map(String) : [],
      notes: data.notes ? String(data.notes) : "",
      updatedAt: data.updatedAt ? String(data.updatedAt) : "",
      sourceUrl,
      bundleId: bundleId || "",
      enabled: true
    };
  }

  function upsert(key, item) {
    const list = readList(key);
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      item.enabled = list[idx].enabled !== false;
      list[idx] = item;
    } else {
      list.push(item);
    }
    writeList(key, list);
  }

  function saveBundleRecord(record, options = {}) {
    const list = readList(KEY_BUNDLES);
    const idx = list.findIndex((b) => b.id === record.id || b.url === record.url);
    const replaceSelection = Boolean(options.replaceSelection);
    if (idx >= 0) {
      const prev = list[idx];
      const nextAddonIds = replaceSelection
        ? Array.from(new Set(record.addonIds || []))
        : Array.from(new Set([...(prev.addonIds || []), ...(record.addonIds || [])]));
      const nextPluginIds = replaceSelection
        ? Array.from(new Set(record.pluginIds || []))
        : Array.from(new Set([...(prev.pluginIds || []), ...(record.pluginIds || [])]));
      list[idx] = {
        ...prev,
        ...record,
        name: prev.customName ? prev.name : (record.name || prev.name),
        addonIds: nextAddonIds,
        pluginIds: nextPluginIds,
        knownAddonIds: Array.from(new Set(record.knownAddonIds || prev.knownAddonIds || nextAddonIds)),
        knownPluginIds: Array.from(new Set(record.knownPluginIds || prev.knownPluginIds || nextPluginIds)),
        pendingNewIds: record.pendingNewIds !== undefined ? record.pendingNewIds : (prev.pendingNewIds || []),
        updateAvailable: false,
        latestVersion: record.version || prev.version || "",
        updatedAt: new Date().toISOString()
      };
    } else {
      const addonIds = Array.from(new Set(record.addonIds || []));
      const pluginIds = Array.from(new Set(record.pluginIds || []));
      list.push({
        id: record.id,
        name: record.name,
        url: record.url,
        version: record.version || "",
        description: record.description || "",
        addonIds,
        pluginIds,
        knownAddonIds: Array.from(new Set(record.knownAddonIds || addonIds)),
        knownPluginIds: Array.from(new Set(record.knownPluginIds || pluginIds)),
        pendingNewIds: Array.isArray(record.pendingNewIds) ? record.pendingNewIds : [],
        updatedAt: new Date().toISOString()
      });
    }
    writeList(KEY_BUNDLES, list);
  }

  function detachItemFromBundles(field, itemId) {
    const list = readList(KEY_BUNDLES).map((b) => ({
      ...b,
      [field]: Array.isArray(b[field]) ? b[field].filter((x) => x !== itemId) : []
    }));
    writeList(KEY_BUNDLES, list);
  }

  Xenon.extensions = {
    getBundles: () => readList(KEY_BUNDLES),
    getBundleById: (id) => readList(KEY_BUNDLES).find((b) => b.id === id) || null,

    getAddons: () => readList(KEY_ADDONS),
    getEnabledAddons: () => readList(KEY_ADDONS).filter((a) => a.enabled !== false),
    getAddonById: (id) => readList(KEY_ADDONS).find((a) => a.id === id) || null,
    deriveThemeFromColor,

    getPlugins: () => readList(KEY_PLUGINS),
    getEnabledPlugins: () => readList(KEY_PLUGINS).filter((p) => p.enabled !== false),

    setAddonEnabled(id, enabled) {
      const list = readList(KEY_ADDONS).map((a) => (a.id === id ? { ...a, enabled: Boolean(enabled) } : a));
      writeList(KEY_ADDONS, list);
    },

    removeAddon(id) {
      writeList(KEY_ADDONS, readList(KEY_ADDONS).filter((a) => a.id !== id));
      detachItemFromBundles("addonIds", id);
    },

    setPluginEnabled(id, enabled) {
      const list = readList(KEY_PLUGINS).map((p) => (p.id === id ? { ...p, enabled: Boolean(enabled) } : p));
      writeList(KEY_PLUGINS, list);
    },

    removePlugin(id) {
      writeList(KEY_PLUGINS, readList(KEY_PLUGINS).filter((p) => p.id !== id));
      detachItemFromBundles("pluginIds", id);
      const settings = Xenon.storage.getSettings();
      if (Array.isArray(settings.playerPriority)) {
        Xenon.storage.saveSettings({ playerPriority: settings.playerPriority.filter((pid) => pid !== id) });
      }
    },

    editBundle(bundleId, changes = {}) {
      const list = readList(KEY_BUNDLES);
      const idx = list.findIndex((b) => b.id === bundleId);
      if (idx < 0) throw new Error("Bundle not found.");
      const nextUrl = changes.url !== undefined ? String(changes.url).trim() : list[idx].url;
      if (!isValidHttpUrl(nextUrl)) {
        throw new Error("Enter a valid http(s) bundle JSON URL.");
      }
      const nextName = changes.name !== undefined ? String(changes.name).trim() : list[idx].name;
      list[idx] = {
        ...list[idx],
        name: nextName || list[idx].name,
        url: nextUrl,
        customName: Boolean(nextName && nextName !== list[idx].name ? true : list[idx].customName),
        updatedAt: new Date().toISOString()
      };
      writeList(KEY_BUNDLES, list);
      return list[idx];
    },

    removeBundle(bundleId, removeItems = false) {
      const bundle = readList(KEY_BUNDLES).find((b) => b.id === bundleId);
      writeList(KEY_BUNDLES, readList(KEY_BUNDLES).filter((b) => b.id !== bundleId));
      if (!removeItems || !bundle) return { removedAddons: 0, removedPlugins: 0 };

      const aIds = new Set(bundle.addonIds || []);
      const pIds = new Set(bundle.pluginIds || []);

      const prevAddons = readList(KEY_ADDONS);
      const nextAddons = prevAddons.filter((a) => !aIds.has(a.id) && a.bundleId !== bundleId);
      writeList(KEY_ADDONS, nextAddons);

      const prevPlugins = readList(KEY_PLUGINS);
      const nextPlugins = prevPlugins.filter((p) => !pIds.has(p.id) && p.bundleId !== bundleId);
      writeList(KEY_PLUGINS, nextPlugins);

      const remainingIds = new Set(nextPlugins.map((p) => p.id));
      const settings = Xenon.storage.getSettings();
      if (Array.isArray(settings.playerPriority)) {
        Xenon.storage.saveSettings({
          playerPriority: settings.playerPriority.filter((pid) => remainingIds.has(pid))
        });
      }

      return {
        removedAddons: prevAddons.length - nextAddons.length,
        removedPlugins: prevPlugins.length - nextPlugins.length
      };
    },

    /**
     * Fetches and validates a bundle JSON URL ONLY.
     */
    async fetchBundle(bundleUrl) {
      const clean = (bundleUrl || "").trim();
      if (!isValidHttpUrl(clean)) {
        throw new Error("Enter a valid http(s) bundle JSON URL.");
      }
      const res = await fetch(withCacheBust(clean), {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!res.ok) throw new Error(`Failed to fetch bundle (HTTP ${res.status}).`);
      let data;
      try { data = await res.json(); } catch (_) { throw new Error("URL did not return valid JSON."); }
      if (!data || typeof data !== "object" || data.type !== "bundle") {
        throw new Error("Only bundle JSON files are accepted.");
      }
      const addons = Array.isArray(data.addons) ? data.addons.map((a) => ({
        ...a,
        tags: normalizeTags(a.tags, { kind: a.kind === "tv" ? "tv" : "page", cursorMode: a.cursorMode, tier: a.tier }),
        resolvedUrl: resolveUrl(a.url, clean)
      })) : [];
      const plugins = Array.isArray(data.plugins) ? data.plugins.map((p) => ({
        ...p,
        tags: normalizeTags(p.tags, { tier: p.tier }),
        resolvedUrl: resolveUrl(p.url, clean)
      })) : [];
      if (!addons.length && !plugins.length) {
        throw new Error("This bundle does not contain any addons or plugins.");
      }
      return {
        id: String(data.id || clean),
        name: String(data.name || "Extension Bundle"),
        version: String(data.version || ""),
        description: String(data.description || ""),
        url: clean,
        addons,
        plugins
      };
    },

    async installSelectedFromBundle(selectedAddons, selectedPlugins, bundleMeta = null, options = {}) {
      const bundleId = bundleMeta ? String(bundleMeta.id || bundleMeta.url || "") : "";
      const replaceSelection = Boolean(options.replaceSelection);
      const installedAddonIds = [];
      const installedPluginIds = [];

      for (const entry of selectedAddons || []) {
        const res = await fetch(withCacheBust(entry.resolvedUrl), {
          cache: "no-store",
          headers: { Accept: "application/json" }
        });
        if (!res.ok) throw new Error(`Failed to load addon: ${entry.name || entry.id}`);
        const raw = await res.json();
        const addon = normalizeAddon(raw, entry.resolvedUrl, bundleId);
        upsert(KEY_ADDONS, addon);
        installedAddonIds.push(addon.id);
      }

      const settings = Xenon.storage.getSettings();
      let order = Array.isArray(settings.playerPriority) ? [...settings.playerPriority] : [];
      for (const entry of selectedPlugins || []) {
        const res = await fetch(withCacheBust(entry.resolvedUrl), {
          cache: "no-store",
          headers: { Accept: "application/json" }
        });
        if (!res.ok) throw new Error(`Failed to load plugin: ${entry.name || entry.id}`);
        const raw = await res.json();
        const plugin = normalizePlugin(raw, entry.resolvedUrl, bundleId);
        upsert(KEY_PLUGINS, plugin);
        if (!order.includes(plugin.id)) order.push(plugin.id);
        installedPluginIds.push(plugin.id);
      }

      // If saving from "Manage items", remove items from this bundle that were unchecked.
      if (replaceSelection && bundleId) {
        const prev = readList(KEY_BUNDLES).find((b) => b.id === bundleId);
        if (prev) {
          const keepA = new Set(installedAddonIds);
          const keepP = new Set(installedPluginIds);
          const removedA = new Set((prev.addonIds || []).filter((id) => !keepA.has(id)));
          const removedP = new Set((prev.pluginIds || []).filter((id) => !keepP.has(id)));
          if (removedA.size) {
            writeList(KEY_ADDONS, readList(KEY_ADDONS).filter((a) => !removedA.has(a.id)));
          }
          if (removedP.size) {
            writeList(KEY_PLUGINS, readList(KEY_PLUGINS).filter((p) => !removedP.has(p.id)));
            order = order.filter((pid) => !removedP.has(pid));
          }
        }
      }

      Xenon.storage.saveSettings({ playerPriority: order });

      if (bundleMeta && bundleMeta.url) {
        saveBundleRecord({
          id: bundleId,
          name: bundleMeta.name,
          url: bundleMeta.url,
          version: bundleMeta.version,
          description: bundleMeta.description,
          addonIds: installedAddonIds,
          pluginIds: installedPluginIds,
          knownAddonIds: bundleMeta.knownAddonIds,
          knownPluginIds: bundleMeta.knownPluginIds,
          pendingNewIds: bundleMeta.pendingNewIds !== undefined ? bundleMeta.pendingNewIds : []
        }, { replaceSelection });
      }

      return {
        installedAddons: installedAddonIds.length,
        installedPlugins: installedPluginIds.length
      };
    },

    async updateBundle(bundleId) {
      const record = readList(KEY_BUNDLES).find((b) => b.id === bundleId);
      if (!record) throw new Error("Bundle not found.");
      const bundle = await this.fetchBundle(record.url);

      // Keep enabled/disabled states for already-installed items; NEVER auto-add new or unchecked sources.
      const trackedAddons = new Set(record.addonIds || []);
      const trackedPlugins = new Set(record.pluginIds || []);
      const prevKnownA = new Set(record.knownAddonIds || record.addonIds || []);
      const prevKnownP = new Set(record.knownPluginIds || record.pluginIds || []);

      const newAddons = bundle.addons.filter((a) => !prevKnownA.has(a.id) && !trackedAddons.has(a.id));
      const newPlugins = bundle.plugins.filter((p) => !prevKnownP.has(p.id) && !trackedPlugins.has(p.id));
      const pendingNewIds = Array.from(new Set([
        ...(record.pendingNewIds || []).filter((id) => !trackedAddons.has(id) && !trackedPlugins.has(id)),
        ...newAddons.map((a) => a.id),
        ...newPlugins.map((p) => p.id)
      ]));

      const toUpdateAddons = bundle.addons.filter((a) => trackedAddons.has(a.id));
      const toUpdatePlugins = bundle.plugins.filter((p) => trackedPlugins.has(p.id));

      const stats = await this.installSelectedFromBundle(toUpdateAddons, toUpdatePlugins, {
        id: record.id,
        name: record.customName ? record.name : bundle.name,
        url: record.url,
        version: bundle.version,
        description: bundle.description,
        knownAddonIds: bundle.addons.map((a) => a.id),
        knownPluginIds: bundle.plugins.map((p) => p.id),
        pendingNewIds
      }, { replaceSelection: false });

      return {
        ...stats,
        version: bundle.version,
        bundle,
        newAddons,
        newPlugins,
        pendingNewCount: pendingNewIds.length
      };
    },

    getPendingUpdatesCount() {
      const bundles = readList(KEY_BUNDLES);
      let count = 0;
      for (let i = 0; i < bundles.length; i++) {
        const b = bundles[i];
        const hasNew = Array.isArray(b.pendingNewIds) && b.pendingNewIds.length > 0;
        if (b.updateAvailable || hasNew) count += 1;
      }
      return count;
    },

    /**
     * Opt-in silent check for bundle version bumps or newly added items.
     * Never installs or enables any source automatically.
     */
    async checkForBundleUpdates(options = {}) {
      const force = Boolean(options.force);
      const list = readList(KEY_BUNDLES);
      if (!list.length) return { checked: 0, updates: 0 };

      const LAST_CHECK_KEY = "xenon_bundle_last_check";
      const now = Date.now();
      if (!force) {
        try {
          const prevAt = Number(sessionStorage.getItem(LAST_CHECK_KEY) || 0);
          if (prevAt && now - prevAt < 10 * 60 * 1000) {
            return { checked: 0, updates: this.getPendingUpdatesCount(), cached: true };
          }
        } catch (_) {}
      }
      try { sessionStorage.setItem(LAST_CHECK_KEY, String(now)); } catch (_) {}

      let updates = 0;
      let checked = 0;
      const nextList = [];

      for (let i = 0; i < list.length; i++) {
        const record = list[i];
        try {
          const bundle = await this.fetchBundle(record.url);
          checked += 1;
          const prevKnownA = new Set(record.knownAddonIds || record.addonIds || []);
          const prevKnownP = new Set(record.knownPluginIds || record.pluginIds || []);
          const trackedA = new Set(record.addonIds || []);
          const trackedP = new Set(record.pluginIds || []);

          const newA = bundle.addons.filter((a) => !prevKnownA.has(a.id) && !trackedA.has(a.id)).map((a) => a.id);
          const newP = bundle.plugins.filter((p) => !prevKnownP.has(p.id) && !trackedP.has(p.id)).map((p) => p.id);
          const pendingNewIds = Array.from(new Set([
            ...(Array.isArray(record.pendingNewIds) ? record.pendingNewIds.filter((id) => !trackedA.has(id) && !trackedP.has(id)) : []),
            ...newA,
            ...newP
          ]));

          const versionChanged = Boolean(bundle.version && record.version && bundle.version !== record.version);
          const updateAvailable = versionChanged || pendingNewIds.length > 0;
          if (updateAvailable) updates += 1;

          nextList.push({
            ...record,
            latestVersion: bundle.version || record.version || "",
            updateAvailable,
            pendingNewIds
          });
        } catch (_) {
          nextList.push(record);
        }
      }

      writeList(KEY_BUNDLES, nextList);
      return { checked, updates, total: this.getPendingUpdatesCount() };
    }
  };
})();
