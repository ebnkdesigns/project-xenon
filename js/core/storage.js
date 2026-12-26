/* Persistent user preferences, watchlist, continue watching, and watched state */
window.Xenon = window.Xenon || {};

(function () {
  const KEYS = {
    settings: "xenon_settings_v3",
    hubProgress: "xenon_hub_progress_v1",
    hubWatchlist: "xenon_hub_watchlist_v1",
    hubWatched: "xenon_hub_watched_v1"
  };

  const DEFAULT_SETTINGS = {
    tmdbApiKey: "",
    anilistEnabled: false,
    autoFallback: true,
    bundleAutoCheck: false, // opt-in silent bundle update check
    playerTimeoutSec: 8,
    portalHintSec: 10,
    playerPriority: [],
    autoLaunch: "none" // "none" | "hub" | "addon:<id>"
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  function mediaKey(item) {
    return `${item.mediaType || "movie"}:${item.id || item.tmdbId || item.anilistId || ""}`;
  }

  function episodeKey(item, season, episode) {
    return `${mediaKey(item)}:s${season || 1}e${episode || 1}`;
  }

  Xenon.storage = {
    getSettings() {
      const saved = readJson(KEYS.settings, {});
      const merged = { ...DEFAULT_SETTINGS, ...saved };
      if (!Array.isArray(merged.playerPriority)) merged.playerPriority = [];
      merged.playerTimeoutSec = Math.max(4, Math.min(25, Number(merged.playerTimeoutSec) || 8));
      const hintSec = Number(merged.portalHintSec);
      merged.portalHintSec = Number.isFinite(hintSec) ? Math.max(0, Math.min(30, hintSec)) : 10;
      merged.bundleAutoCheck = Boolean(merged.bundleAutoCheck);
      return merged;
    },

    saveSettings(partial) {
      const next = { ...this.getSettings(), ...partial };
      writeJson(KEYS.settings, next);
      return next;
    },

    clearHistory() { writeJson(KEYS.hubProgress, []); },
    clearWatchlist() { writeJson(KEYS.hubWatchlist, []); },
    clearWatched() { writeJson(KEYS.hubWatched, []); },

    getHubProgress() { return readJson(KEYS.hubProgress, []); },
    saveHubProgress(entry) {
      const list = readJson(KEYS.hubProgress, []);
      const key = mediaKey(entry);
      const filtered = list.filter((x) => mediaKey(x) !== key);
      filtered.unshift({ ...entry, key, updatedAt: Date.now() });
      writeJson(KEYS.hubProgress, filtered.slice(0, 40));
    },
    removeHubProgress(item) {
      if (!item) return;
      const key = mediaKey(item);
      const next = readJson(KEYS.hubProgress, []).filter((x) => mediaKey(x) !== key);
      writeJson(KEYS.hubProgress, next);
    },
    getHubProgressFor(item) {
      const key = mediaKey(item);
      return this.getHubProgress().find((x) => mediaKey(x) === key) || null;
    },

    // Watched state for titles and individual TV/anime episodes
    getWatchedList() { return readJson(KEYS.hubWatched, []); },
    isWatched(item) {
      if (!item) return false;
      const key = mediaKey(item);
      return this.getWatchedList().indexOf(key) >= 0;
    },
    toggleWatched(item) {
      if (!item) return false;
      const key = mediaKey(item);
      const list = this.getWatchedList();
      const idx = list.indexOf(key);
      let watched;
      if (idx >= 0) {
        list.splice(idx, 1);
        watched = false;
      } else {
        list.unshift(key);
        watched = true;
        // Clear from Continue Watching once marked as watched
        this.removeHubProgress(item);
      }
      writeJson(KEYS.hubWatched, list.slice(0, 500));
      return watched;
    },
    isEpisodeWatched(item, season, episode) {
      if (!item) return false;
      const key = episodeKey(item, season, episode);
      return this.getWatchedList().indexOf(key) >= 0;
    },
    toggleEpisodeWatched(item, season, episode) {
      if (!item) return false;
      const key = episodeKey(item, season, episode);
      const list = this.getWatchedList();
      const idx = list.indexOf(key);
      let watched;
      if (idx >= 0) {
        list.splice(idx, 1);
        watched = false;
      } else {
        list.unshift(key);
        watched = true;
      }
      writeJson(KEYS.hubWatched, list.slice(0, 500));
      return watched;
    },

    getHubWatchlist() { return readJson(KEYS.hubWatchlist, []); },
    toggleHubWatchlist(item) {
      const list = readJson(KEYS.hubWatchlist, []);
      const key = mediaKey(item);
      const idx = list.findIndex((x) => mediaKey(x) === key);
      let added;
      if (idx >= 0) {
        list.splice(idx, 1);
        added = false;
      } else {
        list.unshift({ ...item, key, addedAt: Date.now() });
        added = true;
      }
      writeJson(KEYS.hubWatchlist, list.slice(0, 100));
      return added;
    },
    isInHubWatchlist(item) {
      const key = mediaKey(item);
      return this.getHubWatchlist().some((x) => mediaKey(x) === key);
    }
  };
})();
