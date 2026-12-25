/* Extensions Manager — bundle.json only (Addons = portals, Plugins = Xenon+ players) */
window.Xenon = window.Xenon || {};

(function () {
  const KEY_ADDONS = "xenon_addons_v1";
  const KEY_PLUGINS = "xenon_plugins_v1";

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

  function normalizeAddon(data, sourceUrl) {
    if (!data || typeof data !== "object" || data.type !== "addon" || !data.id || !data.name || !isValidHttpUrl(data.url)) {
      throw new Error("Invalid addon JSON");
    }
    const kind = data.kind === "tv" ? "tv" : "page";
    const mode = data.cursorMode === "on" || data.cursorMode === "outside-tv" ? data.cursorMode : "off";
    const tier = data.tier === "paid" || data.tier === "freemium" || data.tier === "free" ? data.tier : "";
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
      tier,
      tags: normalizeTags(data.tags, { kind, cursorMode: mode, tier }),
      languages: Array.isArray(data.languages) ? data.languages.map(String) : [],
      regions: Array.isArray(data.regions) ? data.regions.map(String) : [],
      features: Array.isArray(data.features) ? data.features.map(String) : [],
      requiresAccount: Boolean(data.requiresAccount),
      notes: data.notes ? String(data.notes) : "",
      updatedAt: data.updatedAt ? String(data.updatedAt) : "",
      theme: data.theme && typeof data.theme === "object" ? data.theme : null,
      sourceUrl,
      enabled: true
    };
  }

  function normalizePlugin(data, sourceUrl) {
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

  Xenon.extensions = {
    getAddons: () => readList(KEY_ADDONS),
    getEnabledAddons: () => readList(KEY_ADDONS).filter((a) => a.enabled !== false),
    getAddonById: (id) => readList(KEY_ADDONS).find((a) => a.id === id) || null,

    getPlugins: () => readList(KEY_PLUGINS),
    getEnabledPlugins: () => readList(KEY_PLUGINS).filter((p) => p.enabled !== false),

    setAddonEnabled(id, enabled) {
      const list = readList(KEY_ADDONS).map((a) => (a.id === id ? { ...a, enabled: Boolean(enabled) } : a));
      writeList(KEY_ADDONS, list);
    },

    removeAddon(id) {
      writeList(KEY_ADDONS, readList(KEY_ADDONS).filter((a) => a.id !== id));
    },

    setPluginEnabled(id, enabled) {
      const list = readList(KEY_PLUGINS).map((p) => (p.id === id ? { ...p, enabled: Boolean(enabled) } : p));
      writeList(KEY_PLUGINS, list);
    },

    removePlugin(id) {
      writeList(KEY_PLUGINS, readList(KEY_PLUGINS).filter((p) => p.id !== id));
      const settings = Xenon.storage.getSettings();
      if (Array.isArray(settings.playerPriority)) {
        Xenon.storage.saveSettings({ playerPriority: settings.playerPriority.filter((pid) => pid !== id) });
      }
    },

    /**
     * Fetches and validates a bundle JSON URL ONLY.
     */
    async fetchBundle(bundleUrl) {
      const clean = (bundleUrl || "").trim();
      if (!isValidHttpUrl(clean)) {
        throw new Error("Enter a valid http(s) bundle JSON URL.");
      }
      const res = await fetch(clean, { headers: { Accept: "application/json" } });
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
        name: String(data.name || "Extension Bundle"),
        version: String(data.version || ""),
        description: String(data.description || ""),
        addons,
        plugins
      };
    },

    async installSelectedFromBundle(selectedAddons, selectedPlugins) {
      let installedAddons = 0;
      let installedPlugins = 0;

      for (const entry of selectedAddons || []) {
        const res = await fetch(entry.resolvedUrl, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Failed to load addon: ${entry.name || entry.id}`);
        const raw = await res.json();
        const addon = normalizeAddon(raw, entry.resolvedUrl);
        upsert(KEY_ADDONS, addon);
        installedAddons++;
      }

      const settings = Xenon.storage.getSettings();
      const order = Array.isArray(settings.playerPriority) ? [...settings.playerPriority] : [];
      for (const entry of selectedPlugins || []) {
        const res = await fetch(entry.resolvedUrl, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Failed to load plugin: ${entry.name || entry.id}`);
        const raw = await res.json();
        const plugin = normalizePlugin(raw, entry.resolvedUrl);
        upsert(KEY_PLUGINS, plugin);
        if (!order.includes(plugin.id)) order.push(plugin.id);
        installedPlugins++;
      }
      Xenon.storage.saveSettings({ playerPriority: order });
      return { installedAddons, installedPlugins };
    }
  };
})();
