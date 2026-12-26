/* Xenon+ — Dynamic Player Plugin Adapters (loaded from user-installed Plugins) */
window.Xenon = window.Xenon || {};
Xenon.hub = Xenon.hub || {};

(function () {
  const ACCENT = "11a8a4";

  function applyTemplate(tpl, media) {
    return tpl
      .replace(/\{tmdbId\}/g, encodeURIComponent(media.tmdbId || media.id || ""))
      .replace(/\{anilistId\}/g, encodeURIComponent(media.anilistId || media.id || ""))
      .replace(/\{season\}/g, encodeURIComponent(media.season || 1))
      .replace(/\{episode\}/g, encodeURIComponent(media.episode || 1))
      .replace(/\{color\}/g, ACCENT);
  }

  function makeAdapter(plugin) {
    return {
      id: plugin.id,
      name: plugin.name,
      origins: Array.isArray(plugin.origins) ? plugin.origins : [],
      supportsAnime: Boolean(plugin.supportsAnime && plugin.anime),
      hasPostMessage: plugin.protocol === "event-v1" || plugin.protocol === "json-v1",
      protocol: plugin.protocol || "none",
      allow: plugin.allow || "autoplay *; fullscreen *; encrypted-media; picture-in-picture",

      buildUrl(media) {
        let tpl = plugin.movie;
        if (media.mediaType === "anime" && plugin.anime) tpl = plugin.anime;
        else if (media.mediaType === "tv" && plugin.tv) tpl = plugin.tv;
        if (!tpl) return "";

        let url = applyTemplate(tpl, media);
        if (plugin.progressParam && media.progress > 10) {
          const sep = url.includes("?") ? "&" : "?";
          url += `${sep}${encodeURIComponent(plugin.progressParam)}=${Math.floor(media.progress)}`;
        }
        return url;
      },

      parseEvent(raw) {
        if (plugin.protocol === "event-v1") {
          if (!raw || typeof raw !== "object") return null;
          if (raw.event === "ready" || raw.event === "play") return { type: "ready" };
          if (raw.event === "time") return { type: "time", currentTime: raw.time, duration: raw.duration };
          if (raw.event === "ended") return { type: "ended" };
          if (raw.event === "error") return { type: "error", message: raw.message || "Player error" };
          return null;
        }
        if (plugin.protocol === "json-v1") {
          let data = raw;
          if (typeof raw === "string") {
            try { data = JSON.parse(raw); } catch (_) { return null; }
          }
          if (!data || typeof data !== "object") return null;
          if (data.event === "ready" || data.event === "play") return { type: "ready" };
          if (data.event === "timeupdate") return { type: "time", currentTime: data.currentTime, duration: data.duration };
          if (data.event === "ended") return { type: "ended" };
          if (data.event === "error") return { type: "error", message: data.message || "Player error" };
          if (data.type === "MEDIA_DATA") return { type: "ready" };
          return null;
        }
        return null;
      }
    };
  }

  function getAllAdapters() {
    if (!Xenon.extensions) return [];
    return Xenon.extensions.getEnabledPlugins().map(makeAdapter);
  }

  Xenon.hub.providers = {
    get(id) {
      return getAllAdapters().find((p) => p.id === id) || null;
    },
    getOrderedFor(media) {
      const adapters = getAllAdapters().filter((p) => !media || media.mediaType !== "anime" || p.supportsAnime);
      const order = Xenon.storage.getSettings().playerPriority || [];
      return adapters.sort((a, b) => {
        const ia = order.indexOf(a.id);
        const ib = order.indexOf(b.id);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    },
    // Prefer the player last used for this title when available
    getPreferredStartId(media, preferredProviderId) {
      if (preferredProviderId && this.get(preferredProviderId)) return preferredProviderId;
      const prev = media ? Xenon.storage.getHubProgressFor(media) : null;
      if (prev && prev.lastProvider && this.get(prev.lastProvider)) return prev.lastProvider;
      const ordered = this.getOrderedFor(media);
      return ordered.length ? ordered[0].id : null;
    }
  };
})();
