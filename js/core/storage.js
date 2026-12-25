/* Persistent user preferences, watchlist, and continue watching */
window.Xenon = window.Xenon || {};

(function () {
  const KEYS = {
    settings: "xenon_settings_v2",
    hubProgress: "xenon_hub_progress_v1",
    hubWatchlist: "xenon_hub_watchlist_v1"
  };

  const DEFAULT_SETTINGS = {
    tmdbApiKey: "",
    anilistEnabled: false,
    autoFallback: true,
    playerTimeoutSec: 8,
    portalHintSec: 10,
    playerPriority: ["vidarium", "vidy", "cinelite"],
    autoLaunch: "none" // "none" | "hub" | "catflix" | "atlantic" | "cuebox"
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

  Xenon.storage = {
    getSettings() {
      const saved = readJson(KEYS.settings, {});
      const merged = { ...DEFAULT_SETTINGS, ...saved };
      if (!Array.isArray(merged.playerPriority) || merged.playerPriority.length !== 3) {
        merged.playerPriority = [...DEFAULT_SETTINGS.playerPriority];
      }
      merged.playerTimeoutSec = Math.max(4, Math.min(25, Number(merged.playerTimeoutSec) || 8));
      const hintSec = Number(merged.portalHintSec);
      merged.portalHintSec = Number.isFinite(hintSec) ? Math.max(0, Math.min(30, hintSec)) : 10;
      return merged;
    },

    saveSettings(partial) {
      const next = { ...this.getSettings(), ...partial };
      writeJson(KEYS.settings, next);
      return next;
    },

    clearHistory() {
      writeJson(KEYS.hubProgress, []);
    },

    clearWatchlist() {
      writeJson(KEYS.hubWatchlist, []);
    },

    getHubProgress() { return readJson(KEYS.hubProgress, []); },
    saveHubProgress(entry) {
      const list = readJson(KEYS.hubProgress, []);
      const key = mediaKey(entry);
      const filtered = list.filter((x) => mediaKey(x) !== key);
      filtered.unshift({ ...entry, key, updatedAt: Date.now() });
      writeJson(KEYS.hubProgress, filtered.slice(0, 40));
    },
    getHubProgressFor(item) {
      const key = mediaKey(item);
      return this.getHubProgress().find((x) => mediaKey(x) === key) || null;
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
