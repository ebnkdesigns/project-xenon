/* Option 4 — Embed Player Adapters (Vidarium, Vidy, CineLite) */
window.Xenon = window.Xenon || {};
Xenon.hub = Xenon.hub || {};

(function () {
  function hexAccent() {
    return "11a8a4";
  }

  const PROVIDERS = {
    vidarium: {
      id: "vidarium",
      name: "Vidarium",
      origins: ["https://vidarium.st", "https://www.vidarium.st"],
      supportsAnime: true,
      hasPostMessage: true,
      allow: "autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write",

      buildUrl(media) {
        const s = media.season || 1;
        const e = media.episode || 1;
        const params = new URLSearchParams({
          color: hexAccent(),
          autoplay: "1",
          autonext: "0"
        });
        if (media.progress > 10) params.set("t", String(Math.floor(media.progress)));

        if (media.mediaType === "anime") {
          return `https://vidarium.st/embed/anime/${media.anilistId || media.id}/${e}?${params.toString()}`;
        }
        if (media.mediaType === "tv") {
          return `https://vidarium.st/embed/tv/${media.tmdbId || media.id}/${s}/${e}?${params.toString()}`;
        }
        return `https://vidarium.st/embed/movie/${media.tmdbId || media.id}?${params.toString()}`;
      },

      parseEvent(data) {
        if (!data || typeof data !== "object" || data.type !== "vidarium") return null;
        if (data.event === "ready" || data.event === "play") return { type: "ready" };
        if (data.event === "time") return { type: "time", currentTime: data.time, duration: data.duration };
        if (data.event === "ended") return { type: "ended" };
        if (data.event === "error") return { type: "error", message: data.message || "Vidarium error" };
        return null;
      }
    },

    vidy: {
      id: "vidy",
      name: "Vidy",
      origins: ["https://www.vidy.st", "https://vidy.st"],
      supportsAnime: true,
      hasPostMessage: true,
      allow: "encrypted-media; autoplay *; fullscreen *",

      buildUrl(media) {
        const s = media.season || 1;
        const e = media.episode || 1;
        const params = new URLSearchParams({
          color: hexAccent(),
          autoplay: "true",
          nextEpisode: "false",
          episodeSelector: "true",
          autoplayNextEpisode: "false"
        });
        if (media.progress > 10) params.set("progress", String(Math.floor(media.progress)));

        if (media.mediaType === "anime") {
          return `https://www.vidy.st/anime/${media.anilistId || media.id}/${e}?${params.toString()}`;
        }
        if (media.mediaType === "tv") {
          return `https://www.vidy.st/tv/${media.tmdbId || media.id}/${s}/${e}?${params.toString()}`;
        }
        return `https://www.vidy.st/movie/${media.tmdbId || media.id}?${params.toString()}`;
      },

      parseEvent(raw) {
        let data = raw;
        if (typeof raw === "string") {
          try { data = JSON.parse(raw); } catch (_) { return null; }
        }
        if (!data || typeof data !== "object") return null;
        if (data.event === "ready" || data.event === "play") return { type: "ready" };
        if (data.event === "timeupdate") return { type: "time", currentTime: data.currentTime, duration: data.duration };
        if (data.event === "ended") return { type: "ended" };
        if (data.event === "error") return { type: "error", message: data.message || "Vidy error" };
        if (data.type === "MEDIA_DATA") return { type: "ready" };
        return null;
      }
    },

    cinelite: {
      id: "cinelite",
      name: "CineLite",
      origins: ["https://embed.cinelite.st"],
      supportsAnime: false,
      hasPostMessage: false,
      allow: "autoplay *; fullscreen *; encrypted-media; picture-in-picture",

      buildUrl(media) {
        const s = media.season || 1;
        const e = media.episode || 1;
        if (media.mediaType === "tv") {
          return `https://embed.cinelite.st/tv/${media.tmdbId || media.id}/${s}/${e}`;
        }
        return `https://embed.cinelite.st/movie/${media.tmdbId || media.id}`;
      },

      parseEvent() {
        return null;
      }
    }
  };

  Xenon.hub.providers = {
    MAP: PROVIDERS,
    get(id) { return PROVIDERS[id] || null; },
    getOrderedFor(media) {
      const order = Xenon.storage.getSettings().playerPriority || ["vidarium", "vidy", "cinelite"];
      return order
        .map((id) => PROVIDERS[id])
        .filter((p) => p && (media.mediaType !== "anime" || p.supportsAnime));
    }
  };
})();
