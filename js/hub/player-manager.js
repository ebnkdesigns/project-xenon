/* Fullscreen Player Manager — actual player unobstructed, minimal auto-hiding top bar */
window.Xenon = window.Xenon || {};
Xenon.hub = Xenon.hub || {};

(function () {
  let activeMedia = null;
  let activeProviderId = null;
  let failedIds = new Set();
  let orderedProviders = [];
  let fallbackTimer = null;
  let messageHandler = null;
  let currentIframe = null;
  let topBar = null;
  let statusOverlay = null;
  let dimTimer = null;
  let hudVisible = true;
  let lastSavedSec = 0;
  let playing = true;
  let curTime = 0;
  let cursorAutoEnabled = false;
  let cursorWasOnBeforePlayer = false;

  function clearTimers() {
    clearTimeout(fallbackTimer);
    clearTimeout(dimTimer);
    fallbackTimer = null;
    dimTimer = null;
  }

  function detachListener() {
    if (messageHandler) {
      window.removeEventListener("message", messageHandler);
      messageHandler = null;
    }
  }

  function sendPlayerCmd(cmd, value) {
    if (!currentIframe || !currentIframe.contentWindow || !activeProviderId) return;
    const provider = Xenon.hub.providers.get(activeProviderId);
    if (!provider || provider.protocol !== "event-v1" || !provider.origins || !provider.origins.length) return;
    try {
      currentIframe.contentWindow.postMessage(
        { type: provider.id, cmd, value },
        provider.origins[0]
      );
    } catch (_) {}
  }

  function showTopBar() {
    hudVisible = true;
    clearTimeout(dimTimer);
    if (topBar) {
      topBar.classList.remove("dim");
      topBar.classList.add("visible");
    }
    dimTimer = setTimeout(hideTopBar, 3800);
  }

  function hideTopBar() {
    hudVisible = false;
    clearTimeout(dimTimer);
    if (topBar) {
      topBar.classList.add("dim");
      topBar.classList.remove("visible");
    }
  }

  function updatePills() {
    if (!topBar) return;
    topBar.querySelectorAll("[data-provider]").forEach((btn) => {
      const id = btn.dataset.provider;
      btn.classList.toggle("active", id === activeProviderId);
      btn.classList.toggle("failed", failedIds.has(id));
    });
  }

  function tryNextProvider() {
    if (!activeProviderId) return;
    failedIds.add(activeProviderId);
    updatePills();

    const next = orderedProviders.find((p) => !failedIds.has(p.id));
    if (next) {
      Xenon.toast.show(`Switching to ${next.name}`, "info", 2200);
      loadProvider(next.id, true);
    } else if (statusOverlay) {
      statusOverlay.classList.remove("hidden");
      statusOverlay.querySelector(".spinner").classList.add("hidden");
      statusOverlay.querySelector("h3").textContent = "Unavailable";
      statusOverlay.querySelector("p").textContent = "Try selecting another player above.";
    }
  }

  function loadProvider(providerId, allowAutoFallback) {
    const provider = Xenon.hub.providers.get(providerId);
    if (!provider || !currentIframe) return;

    clearTimeout(fallbackTimer);
    activeProviderId = providerId;
    playing = true;
    curTime = activeMedia.progress || 0;
    updatePills();

    const settings = Xenon.storage.getSettings();
    const timeoutMs = (settings.playerTimeoutSec || 8) * 1000;

    if (statusOverlay) {
      statusOverlay.classList.remove("hidden");
      statusOverlay.querySelector(".spinner").classList.remove("hidden");
      statusOverlay.querySelector("h3").textContent = provider.name;
      statusOverlay.querySelector("p").textContent = "Loading…";
    }

    currentIframe.setAttribute("allow", provider.allow);
    currentIframe.src = provider.buildUrl(activeMedia);

    currentIframe.onload = () => {
      clearTimeout(fallbackTimer);
      if (statusOverlay) statusOverlay.classList.add("hidden");
      // Focus the real player immediately and auto-hide top bar
      try { currentIframe.focus(); } catch (_) {}
      clearTimeout(dimTimer);
      dimTimer = setTimeout(hideTopBar, 2600);
    };

    if (allowAutoFallback) {
      fallbackTimer = setTimeout(() => {
        if (activeProviderId === provider.id) tryNextProvider();
      }, timeoutMs);
    }
  }

  Xenon.hub.playerManager = {
    isOpen() {
      const layer = document.getElementById("player-layer");
      return Boolean(layer && !layer.classList.contains("hidden") && activeMedia);
    },

    open(media, preferredProviderId = null) {
      const { el, clear } = Xenon.dom;
      const settings = Xenon.storage.getSettings();
      const layer = document.getElementById("player-layer");
      clear(layer);
      layer.classList.remove("hidden");
      layer.setAttribute("aria-hidden", "false");

      clearTimers();
      detachListener();
      failedIds = new Set();
      lastSavedSec = 0;

      const prev = Xenon.storage.getHubProgressFor(media);
      const resumeSec = prev && (media.mediaType === "movie" || (prev.season === media.season && prev.episode === media.episode))
        ? prev.progress || 0
        : 0;

      activeMedia = { ...media, progress: resumeSec };
      orderedProviders = Xenon.hub.providers.getOrderedFor(activeMedia);

      if (!orderedProviders.length) {
        layer.appendChild(el("div", { class: "player-status-overlay" }, [
          el("i", { class: "fa-solid fa-puzzle-piece", style: { fontSize: "2.4rem", opacity: "0.7" } }),
          el("h3", { text: "No player plugins installed" }),
          el("p", { text: "Add player plugins from a bundle in Addons & Plugins to play titles in Xenon+." }),
          el("div", { style: { display: "flex", gap: "0.7rem", marginTop: "0.5rem" } }, [
            el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: () => this.close() }, ["Back"]),
            el("button", {
              class: "m3-btn m3-btn-filled",
              "data-focusable": true,
              onClick: () => { this.close(); Xenon.app.navigate("extensions"); }
            }, ["Open Addons & Plugins"])
          ])
        ]));
        Xenon.focus.focusFirst(layer);
        return;
      }

      const startProvider = Xenon.hub.providers.getPreferredStartId(activeMedia, preferredProviderId);

      // Inside the native Tizen .tpk, open the player URL directly in the top-level WebView.
      // Cross-origin iframes block synthesized cursor clicks and lag heavily on TV GPUs.
      if (window.xenonBridge && typeof window.xenonBridge.postMessage === "function") {
        const players = orderedProviders
          .map((p) => ({ name: String(p.name || "Player"), url: String(p.buildUrl(activeMedia) || "") }))
          .filter((p) => Boolean(p.url));
        if (!players.length) {
          this.close();
          Xenon.toast.show("No compatible player URL found", "error", 2800);
          return;
        }
        const startIdx = Math.max(0, orderedProviders.findIndex((p) => p.id === startProvider));
        const safeIdx = Math.min(startIdx, players.length - 1);
        const chosen = players[safeIdx];

        const subtitle = media.mediaType === "tv"
          ? `S${media.season || 1} E${media.episode || 1}${media.episodeName ? ` · ${media.episodeName}` : ""}`
          : (media.mediaType === "anime" ? `Episode ${media.episode || 1}` : (media.year || ""));

        let nextPlayers = [];
        let nextSubtitle = "";
        let nextSeason = 0;
        let nextEpisode = 0;
        if (media.nextEpisodeMeta) {
          const nm = { ...activeMedia, season: media.nextEpisodeMeta.season, episode: media.nextEpisodeMeta.episode, progress: 0 };
          nextPlayers = orderedProviders
            .map((p) => ({ name: String(p.name || "Player"), url: String(p.buildUrl(nm) || "") }))
            .filter((p) => Boolean(p.url));
          nextSeason = Number(media.nextEpisodeMeta.season) || 1;
          nextEpisode = Number(media.nextEpisodeMeta.episode) || 1;
          nextSubtitle = media.mediaType === "tv"
            ? `S${nextSeason} E${nextEpisode}${media.nextEpisodeMeta.name ? ` · ${media.nextEpisodeMeta.name}` : ""}`
            : `Episode ${nextEpisode}`;
        }

        if (Xenon.views && Xenon.views.hub && typeof Xenon.views.hub.saveReturnState === "function") {
          Xenon.views.hub.saveReturnState();
        }
        const progressBase = {
          id: activeMedia.id,
          tmdbId: activeMedia.tmdbId,
          anilistId: activeMedia.anilistId,
          mediaType: activeMedia.mediaType,
          title: activeMedia.title,
          poster: activeMedia.poster,
          backdrop: activeMedia.backdrop,
          year: activeMedia.year,
          season: activeMedia.season || 1,
          episode: activeMedia.episode || 1,
          progress: activeMedia.progress || 0,
          duration: 0,
          lastProvider: startProvider
        };
        Xenon.storage.saveHubProgress(progressBase);
        try { sessionStorage.setItem("xenon_active_media", JSON.stringify(progressBase)); } catch (_) {}

        // Build payload BEFORE calling this.close() (which resets activeMedia = null).
        const payload = {
          action: "openPlayer",
          url: chosen.url,
          title: String(activeMedia.title || "Xenon+"),
          subtitle: String(subtitle || ""),
          players,
          playerIdx: safeIdx,
          autoFallback: Boolean(settings.autoFallback && !preferredProviderId),
          timeoutSec: Number(settings.playerTimeoutSec) || 8,
          hintSec: Number.isFinite(Number(settings.portalHintSec)) ? Number(settings.portalHintSec) : 10,
          nextPlayers,
          nextSubtitle: String(nextSubtitle || ""),
          nextSeason,
          nextEpisode
        };

        try {
          window.xenonBridge.postMessage(JSON.stringify(payload));
          this.close();
        } catch (err) {
          console.error("[Xenon] openPlayer bridge error:", err);
          Xenon.toast.show("Could not launch player: " + ((err && err.message) || err), "error", 3600);
        }
        return;
      }

      const displayTitle = media.mediaType === "tv" || media.mediaType === "anime"
        ? `${media.title} · ${media.mediaType === "tv" ? `S${media.season || 1} E${media.episode || 1}` : `Ep ${media.episode || 1}`}`
        : media.title;

      currentIframe = el("iframe", {
        tabindex: "0",
        allowfullscreen: true,
        referrerpolicy: "no-referrer-when-downgrade"
      });

      statusOverlay = el("div", { class: "player-status-overlay" }, [
        el("div", { class: "spinner" }),
        el("h3", { text: "Loading" }),
        el("p", { text: "" })
      ]);

      const stage = el("div", { class: "player-stage" }, [currentIframe, statusOverlay]);

      const triggerStrip = el("div", {
        class: "player-top-trigger",
        onMouseenter: () => showTopBar(),
        onMousemove: () => showTopBar()
      });

      const group = el("div", { class: "m3-btn-group" }, orderedProviders.map((p) =>
        el("button", {
          "data-focusable": true,
          "data-provider": p.id,
          onClick: () => {
            failedIds.delete(p.id);
            loadProvider(p.id, false);
          }
        }, [p.name])
      ));

      topBar = el("div", {
        class: "player-top-bar visible",
        onMouseenter: () => { clearTimeout(dimTimer); hudVisible = true; topBar.classList.remove("dim"); topBar.classList.add("visible"); },
        onMouseleave: () => { clearTimeout(dimTimer); dimTimer = setTimeout(hideTopBar, 1800); }
      }, [
        el("div", { class: "player-top-left" }, [
          el("button", {
            class: "m3-icon-btn",
            "data-focusable": true,
            "aria-label": "Back",
            onClick: () => this.close()
          }, [el("i", { class: "fa-solid fa-arrow-left" })]),
          el("span", { class: "player-title", text: displayTitle })
        ]),
        el("div", { class: "player-top-right" }, [
          group,
          media.onNext ? el("button", {
            class: "m3-btn m3-btn-filled m3-btn-sm",
            "data-focusable": true,
            onClick: () => {
              const fn = media.onNext;
              this.close();
              fn();
            }
          }, ["Next", el("i", { class: "fa-solid fa-forward-step" })]) : null
        ])
      ]);

      layer.appendChild(stage);
      layer.appendChild(triggerStrip);
      layer.appendChild(topBar);

      messageHandler = (e) => {
        const provider = Xenon.hub.providers.get(activeProviderId);
        if (!provider || !provider.origins.includes(e.origin)) return;
        const parsed = provider.parseEvent(e.data);
        if (!parsed) return;

        if (e.data && e.data.event === "play") playing = true;
        if (e.data && e.data.event === "pause") playing = false;

        if (parsed.type === "ready") {
          clearTimeout(fallbackTimer);
          if (statusOverlay) statusOverlay.classList.add("hidden");
        } else if (parsed.type === "error") {
          clearTimeout(fallbackTimer);
          if (settings.autoFallback && !preferredProviderId) tryNextProvider();
          else Xenon.toast.show(`${provider.name} unavailable`, "error", 3200);
        } else if (parsed.type === "time" && typeof parsed.currentTime === "number") {
          clearTimeout(fallbackTimer);
          curTime = parsed.currentTime;
          const now = Math.floor(curTime);
          if (now > 5 && now - lastSavedSec >= 5) {
            lastSavedSec = now;
            Xenon.storage.saveHubProgress({
              id: activeMedia.id,
              tmdbId: activeMedia.tmdbId,
              anilistId: activeMedia.anilistId,
              mediaType: activeMedia.mediaType,
              title: activeMedia.title,
              poster: activeMedia.poster,
              backdrop: activeMedia.backdrop,
              year: activeMedia.year,
              season: activeMedia.season || 1,
              episode: activeMedia.episode || 1,
              progress: now,
              duration: Math.floor(parsed.duration || 0),
              lastProvider: activeProviderId
            });
          }
        } else if (parsed.type === "ended" && activeMedia.onNext) {
          const fn = activeMedia.onNext;
          this.close();
          fn();
        }
      };
      window.addEventListener("message", messageHandler);

      loadProvider(startProvider, settings.autoFallback && !preferredProviderId);

      // Auto-enable cursor when the player opens; remember whether the user already had it on.
      cursorWasOnBeforePlayer = Boolean(Xenon.cursor && Xenon.cursor.isEnabled());
      if (!cursorWasOnBeforePlayer && Xenon.cursor) {
        cursorAutoEnabled = true;
        Xenon.cursor.enable(true);
      } else {
        cursorAutoEnabled = false;
      }
    },

    onAction(action) {
      if (action === "playpause") {
        playing = !playing;
        sendPlayerCmd(playing ? "play" : "pause");
        return true;
      }
      if (action === "rewind") {
        curTime = Math.max(0, curTime - 10);
        sendPlayerCmd("seek", Math.floor(curTime));
        return true;
      }
      if (action === "ff") {
        curTime += 10;
        sendPlayerCmd("seek", Math.floor(curTime));
        return true;
      }
      if (action === "red") {
        if (activeProviderId) {
          failedIds.delete(activeProviderId);
          loadProvider(activeProviderId, false);
        }
        return true;
      }
      if (action === "blue") {
        this.close();
        Xenon.app.navigate("launcher");
        return true;
      }
      if (action === "info") {
        if (hudVisible) hideTopBar();
        else showTopBar();
        return true;
      }
      if (action === "back" || action === "stop") {
        this.close();
        return true;
      }
      return false;
    },

    close() {
      clearTimers();
      detachListener();
      if (cursorAutoEnabled && !cursorWasOnBeforePlayer && Xenon.cursor && Xenon.cursor.isEnabled()) {
        Xenon.cursor.disable(true);
      }
      cursorAutoEnabled = false;
      cursorWasOnBeforePlayer = false;
      activeMedia = null;
      activeProviderId = null;
      currentIframe = null;
      topBar = null;
      statusOverlay = null;
      const layer = document.getElementById("player-layer");
      Xenon.dom.clear(layer);
      layer.classList.add("hidden");
      layer.setAttribute("aria-hidden", "true");
    }
  };
})();
