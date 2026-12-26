/* Xenon+ — Media library with genre/sort filters, trailers & live search */
window.Xenon = window.Xenon || {};
Xenon.views = Xenon.views || {};

(function () {
  let rootMain = null;
  let railEl = null;
  let activeTab = "home";
  let navStack = [];
  let hintEl = null;
  let hintTimer = null;

  // Decoded-image bitmap cache (LRU capped so TV RAM stays healthy)
  const MAX_IMG_CACHE = 160;
  const imgCache = new Map();

  function rememberImg(url) {
    if (!url) return;
    if (imgCache.has(url)) return;
    if (imgCache.size >= MAX_IMG_CACHE) {
      const firstKey = imgCache.keys().next().value;
      imgCache.delete(firstKey);
    }
    const pre = new Image();
    pre.decoding = "async";
    pre.src = url;
    imgCache.set(url, pre);
  }

  function clearHubColorHint() {
    clearTimeout(hintTimer);
    hintTimer = null;
    if (hintEl) {
      hintEl.remove();
      hintEl = null;
    }
  }

  function showHubColorHint() {
    const { el } = Xenon.dom;
    clearHubColorHint();
    try {
      if (sessionStorage.getItem("xenon_hub_hint_shown") === "1") return;
      sessionStorage.setItem("xenon_hub_hint_shown", "1");
    } catch (_) {}

    const sec = Xenon.storage.getSettings().portalHintSec;
    if (!sec || sec <= 0) return;

    hintEl = el("div", { class: "portal-hint", "aria-live": "polite" }, [
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot green" }), "Toggle cursor"]),
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot yellow" }), "Remove (Continue watching)"]),
      el("span", { class: "portal-hint-item" }, [el("span", { class: "color-dot blue" }), "Launcher"])
    ]);

    document.body.appendChild(hintEl);
    hintTimer = setTimeout(() => {
      if (!hintEl) return;
      const node = hintEl;
      node.classList.add("leaving");
      setTimeout(() => {
        node.remove();
        if (hintEl === node) hintEl = null;
      }, 320);
    }, sec * 1000);
  }

  function setRailActive(tab) {
    activeTab = tab;
    if (!railEl) return;
    railEl.querySelectorAll(".rail-btn[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
  }

  function makeSafeImg(src, alt, cls = "", onFail = null, eager = false) {
    const img = document.createElement("img");
    if (cls) img.className = cls;
    img.alt = alt || "";
    img.decoding = "async";
    if (!eager) img.loading = "lazy";
    if (imgCache.has(src)) img.classList.add("loaded");
    img.addEventListener("load", () => {
      img.classList.add("loaded");
      rememberImg(src);
    });
    img.addEventListener("error", () => {
      img.remove();
      if (typeof onFail === "function") onFail();
    });
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add("loaded");
      rememberImg(src);
    }
    return img;
  }

  function openTrailerModal(youtubeKey, title = "Trailer") {
    // YouTube rejects iframe embeds on file:// origins with Error 153.
    // Inside the native Tizen .tpk, open the watch URL directly in the top-level WebView.
    if (window.xenonBridge && typeof window.xenonBridge.postMessage === "function") {
      if (Xenon.views && Xenon.views.hub && typeof Xenon.views.hub.saveReturnState === "function") {
        Xenon.views.hub.saveReturnState();
      }
      const settings = Xenon.storage.getSettings();
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeKey)}`;
      try {
        window.xenonBridge.postMessage(JSON.stringify({
          action: "openPlayer",
          url: watchUrl,
          title: String(title || "Trailer"),
          subtitle: "Trailer",
          players: [{ name: "YouTube", url: watchUrl }],
          playerIdx: 0,
          autoFallback: false,
          timeoutSec: Number(settings.playerTimeoutSec) || 8,
          hintSec: Number.isFinite(Number(settings.portalHintSec)) ? Number(settings.portalHintSec) : 10,
          nextPlayers: [],
          nextSubtitle: "",
          nextSeason: 0,
          nextEpisode: 0
        }));
      } catch (err) {
        Xenon.toast.show("Could not open trailer: " + ((err && err.message) || err), "error", 3200);
      }
      return;
    }

    const { el, clear } = Xenon.dom;
    const modal = document.getElementById("modal-layer");
    clear(modal);
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");

    const closeModal = () => {
      clear(modal);
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
      modal.onclick = null;
    };

    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    const closeBtn = el("button", {
      class: "m3-icon-btn trailer-close-btn",
      "data-focusable": true,
      "aria-label": "Close trailer",
      onClick: closeModal
    }, [el("i", { class: "fa-solid fa-xmark" })]);

    modal.appendChild(el("div", { class: "trailer-modal-card" }, [
      closeBtn,
      el("iframe", {
        src: `https://www.youtube.com/embed/${youtubeKey}?autoplay=1&rel=0`,
        allow: "autoplay; fullscreen; encrypted-media; picture-in-picture",
        allowfullscreen: true
      })
    ]));
    Xenon.focus.set(closeBtn, false);
  }

  function closeModalIfOpen() {
    const modal = document.getElementById("modal-layer");
    if (modal && !modal.classList.contains("hidden")) {
      Xenon.dom.clear(modal);
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
      modal.onclick = null;
      return true;
    }
    return false;
  }

  function renderPosterCard(item, onClick, opts = {}) {
    const { el } = Xenon.dom;
    const progress = item.progress && item.duration ? Math.min(100, (item.progress / item.duration) * 100) : 0;
    const watched = Xenon.storage && Xenon.storage.isWatched(item);

    const frame = el("div", { class: "poster-frame" });
    const showFallback = () => {
      if (frame.querySelector(".poster-placeholder")) return;
      frame.appendChild(el("div", { class: "poster-placeholder" }, [
        el("i", { class: "fa-solid fa-film" }),
        el("span", { text: item.title })
      ]));
    };

    if (item.poster) frame.appendChild(makeSafeImg(item.poster, item.title, "", showFallback, Boolean(opts.eager)));
    else showFallback();

    if (watched) {
      frame.appendChild(el("div", { class: "watched-badge", "aria-label": "Watched" }, [el("i", { class: "fa-solid fa-check" })]));
    }

    if (progress > 0 && !watched) {
      frame.appendChild(el("div", { class: "poster-progress" }, [el("div", { style: { width: `${progress}%` } })]));
    }

    return el("button", {
      class: "poster-card",
      "data-focusable": true,
      "data-cw-key": opts.isContinueWatching ? `${item.mediaType || "movie"}:${item.id || item.tmdbId || item.anilistId || ""}` : undefined,
      "data-media-type": opts.isContinueWatching ? (item.mediaType || "movie") : undefined,
      "data-media-id": opts.isContinueWatching ? String(item.id || item.tmdbId || item.anilistId || "") : undefined,
      onClick
    }, [
      frame,
      el("div", { class: "poster-title", text: item.title }),
      el("div", { class: "poster-sub", text: item.season && item.mediaType === "tv" ? `S${item.season} E${item.episode}` : (item.year || "") })
    ]);
  }

  function renderRow(label, items, onSelect, opts = {}) {
    const { el } = Xenon.dom;
    const track = el("div", { class: "row-track" }, items.map((item) => renderPosterCard(item, () => onSelect(item), opts)));

    const leftCue = el("div", { class: "row-edge-cue left", "aria-hidden": "true" }, [el("i", { class: "fa-solid fa-chevron-left" })]);
    const rightCue = el("div", { class: "row-edge-cue right", "aria-hidden": "true" }, [el("i", { class: "fa-solid fa-chevron-right" })]);

    let cueRaf = null;
    function updateCues() {
      cueRaf = null;
      const canScroll = track.scrollWidth > track.clientWidth + 4;
      leftCue.classList.toggle("visible", canScroll && track.scrollLeft > 8);
      rightCue.classList.toggle("visible", canScroll && track.scrollLeft + track.clientWidth < track.scrollWidth - 8);
    }

    function scheduleCues() {
      if (cueRaf) return;
      cueRaf = requestAnimationFrame(updateCues);
    }

    track.addEventListener("scroll", scheduleCues, { passive: true });
    track.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && track.scrollWidth > track.clientWidth) {
        const atStart = track.scrollLeft <= 0 && e.deltaY < 0;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1 && e.deltaY > 0;
        if (!atStart && !atEnd) {
          e.preventDefault();
          track.scrollLeft += e.deltaY * 1.15;
        }
      }
    }, { passive: false });

    const wrap = el("div", { class: "row-track-wrap" }, [leftCue, track, rightCue]);
    requestAnimationFrame(updateCues);

    return el("section", { class: "row-section" }, [
      el("div", { class: "row-header" }, [
        el("h2", { text: label }),
        opts.hint ? el("span", { class: "row-header-hint", text: opts.hint }) : null
      ]),
      wrap
    ]);
  }

  function requireKeyPanel() {
    const { el } = Xenon.dom;
    return el("div", { class: "state-panel", style: { minHeight: "72vh" } }, [
      el("i", { class: "fa-solid fa-key", style: { fontSize: "2.4rem", opacity: "0.7" } }),
      el("h3", { text: "Add a TMDB key" }),
      el("p", { text: "Enter your TMDB key in Settings to browse Xenon+." }),
      el("button", { class: "m3-btn m3-btn-filled", "data-focusable": true, onClick: () => Xenon.app.navigate("settings") }, [
        el("i", { class: "fa-solid fa-gear" }),
        "Open Settings"
      ])
    ]);
  }

  function playWithPlayer(item, season = 1, episode = 1, preferredProvider = null, onNext = null, extra = {}) {
    Xenon.hub.playerManager.open({
      id: item.id,
      tmdbId: item.tmdbId || item.id,
      anilistId: item.anilistId || item.id,
      mediaType: item.mediaType,
      title: item.title,
      poster: item.poster,
      backdrop: item.backdrop,
      year: item.year,
      season,
      episode,
      episodeName: extra.episodeName || "",
      nextEpisodeMeta: extra.nextEpisodeMeta || null,
      onNext
    }, preferredProvider);
  }

  function renderBackdrop(src, cls) {
    if (!src) return null;
    const img = document.createElement("img");
    img.className = cls;
    img.alt = "";
    img.decoding = "async";
    if (imgCache.has(src)) img.classList.add("loaded");
    img.addEventListener("load", () => {
      img.classList.add("loaded");
      rememberImg(src);
    });
    img.addEventListener("error", () => img.remove());
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add("loaded");
      rememberImg(src);
    }
    return img;
  }

  function makeWatchlistBtn(item, cls = "m3-btn m3-btn-tonal") {
    const { el, clear } = Xenon.dom;
    let inList = Xenon.storage.isInHubWatchlist(item);
    const btn = el("button", {
      class: cls,
      "data-focusable": true,
      onClick: () => {
        inList = Xenon.storage.toggleHubWatchlist(item);
        clear(btn);
        btn.appendChild(el("i", { class: inList ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark" }));
        btn.appendChild(document.createTextNode(inList ? "Saved" : "Watchlist"));
      }
    }, [el("i", { class: inList ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark" }), inList ? "Saved" : "Watchlist"]);
    return btn;
  }

  function makeWatchedBtn(item, onToggled = null) {
    const { el, clear } = Xenon.dom;
    let watched = Xenon.storage.isWatched(item);
    const btn = el("button", {
      class: "m3-btn m3-btn-tonal",
      "data-focusable": true,
      onClick: () => {
        watched = Xenon.storage.toggleWatched(item);
        clear(btn);
        btn.appendChild(el("i", { class: watched ? "fa-solid fa-circle-check" : "fa-regular fa-circle-check" }));
        btn.appendChild(document.createTextNode(watched ? "Watched" : "Mark watched"));
        Xenon.toast.show(watched ? "Marked as watched" : "Marked unwatched", "info", 1600);
        if (typeof onToggled === "function") onToggled(watched);
      }
    }, [
      el("i", { class: watched ? "fa-solid fa-circle-check" : "fa-regular fa-circle-check" }),
      watched ? "Watched" : "Mark watched"
    ]);
    return btn;
  }

  function makeRemoveContinueBtn(item, onRemoved = null) {
    const { el } = Xenon.dom;
    if (!Xenon.storage.getHubProgressFor(item)) return null;
    const btn = el("button", {
      class: "m3-btn m3-btn-tonal",
      "data-focusable": true,
      onClick: () => {
        Xenon.storage.removeHubProgress(item);
        btn.remove();
        Xenon.toast.show("Removed from Continue watching", "info", 1800);
        if (typeof onRemoved === "function") onRemoved();
      }
    }, [el("i", { class: "fa-solid fa-xmark" }), "Remove progress"]);
    return btn;
  }

  function showAnimeDetail(item) {
    navStack.push({ type: "anime", item });
    const { el, clear } = Xenon.dom;
    clear(rootMain);

    const providers = Xenon.hub.providers.getOrderedFor(item);
    const epCount = Math.min(item.episodesCount || 12, 100);
    const playBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      onClick: () => playWithPlayer(
        item, 1, 1, null,
        epCount > 1 ? () => playWithPlayer(item, 1, 2) : null,
        { nextEpisodeMeta: epCount > 1 ? { season: 1, episode: 2, name: "" } : null }
      )
    }, [el("i", { class: "fa-solid fa-play" }), "Play Ep 1"]);

    const removeCwBtn = makeRemoveContinueBtn(item);
    const posterBox = el("div", { class: "detail-poster" });
    if (item.poster) posterBox.appendChild(makeSafeImg(item.poster, item.title));

    rootMain.appendChild(el("section", { class: "detail-hero" }, [
      renderBackdrop(item.backdrop, "detail-bg"),
      el("div", { class: "detail-inner" }, [
        posterBox,
        el("div", { class: "detail-info" }, [
          el("div", { class: "hero-meta" }, [
            item.year ? el("span", { class: "meta-pill", text: item.year }) : null,
            item.rating ? el("span", { class: "meta-pill" }, [el("i", { class: "fa-solid fa-star star" }), ` ${item.rating}`]) : null
          ]),
          el("h1", { text: item.title }),
          el("p", { class: "overview", text: item.overview }),
          el("div", { class: "hero-actions" }, [
            playBtn,
            makeWatchlistBtn(item),
            makeWatchedBtn(item, (w) => { if (w && removeCwBtn && removeCwBtn.isConnected) removeCwBtn.remove(); }),
            removeCwBtn,
            providers.length ? el("div", { class: "m3-btn-group" }, providers.map((p) =>
              el("button", { "data-focusable": true, onClick: () => playWithPlayer(item, 1, 1, p.id) }, [p.name])
            )) : null
          ])
        ])
      ])
    ]));

    const epGrid = el("div", { class: "chip-bar" });
    for (let ep = 1; ep <= epCount; ep++) {
      const epWatched = Xenon.storage.isEpisodeWatched(item, 1, ep);
      epGrid.appendChild(el("button", {
        class: `m3-chip${epWatched ? " active" : ""}`,
        "data-focusable": true,
        onClick: () => playWithPlayer(
          item, 1, ep, null,
          ep < epCount ? () => playWithPlayer(item, 1, ep + 1) : null,
          { nextEpisodeMeta: ep < epCount ? { season: 1, episode: ep + 1, name: "" } : null }
        )
      }, [epWatched ? el("i", { class: "fa-solid fa-check", style: { marginRight: "0.35rem" } }) : null, `Episode ${ep}`]));
    }
    rootMain.appendChild(el("section", { class: "detail-section" }, [
      el("h2", { text: "Episodes" }),
      epGrid
    ]));
    rootMain.scrollTop = 0;
    Xenon.focus.set(playBtn, false);
  }

  async function showDetail(item, push = true) {
    if (item.mediaType === "anime") return showAnimeDetail(item);
    if (push) navStack.push({ type: "detail", item });
    const { el, clear } = Xenon.dom;
    clear(rootMain);
    rootMain.appendChild(el("div", { class: "state-panel", style: { minHeight: "60vh" } }, [el("div", { class: "spinner" })]));

    const detail = await Xenon.hub.tmdb.getDetails(item.mediaType, item.id);
    if (!detail) {
      clear(rootMain);
      rootMain.appendChild(el("div", { class: "state-panel" }, [
        el("h3", { text: "Could not load title" }),
        el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: () => goBack() }, [
          el("i", { class: "fa-solid fa-arrow-left" }),
          "Back"
        ])
      ]));
      Xenon.focus.focusFirst(rootMain);
      return;
    }

    const t = detail.item;
    const providers = Xenon.hub.providers.getOrderedFor(t);
    const prev = Xenon.storage.getHubProgressFor(t);
    const resumeS = (prev && prev.season) || 1;
    const resumeE = (prev && prev.episode) || 1;
    const playLabel = t.mediaType === "tv"
      ? (prev ? `Resume S${resumeS} E${resumeE}` : "Play")
      : (prev && prev.progress > 30 ? `Resume ${Xenon.dom.formatTime(prev.progress)}` : "Play");

    const playBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      onClick: () => playWithPlayer(t, resumeS, resumeE, null)
    }, [el("i", { class: "fa-solid fa-play" }), playLabel]);

    const removeCwBtn = makeRemoveContinueBtn(t);
    const posterBox = el("div", { class: "detail-poster" });
    if (t.poster) {
      posterBox.appendChild(makeSafeImg(t.poster, t.title, "", () => {
        posterBox.appendChild(el("div", { class: "poster-placeholder" }, [el("i", { class: "fa-solid fa-film" })]));
      }, true));
    } else {
      posterBox.appendChild(el("div", { class: "poster-placeholder" }, [el("i", { class: "fa-solid fa-film" })]));
    }

    clear(rootMain);
    rootMain.appendChild(el("section", { class: "detail-hero" }, [
      renderBackdrop(t.backdrop, "detail-bg"),
      el("div", { class: "detail-inner" }, [
        posterBox,
        el("div", { class: "detail-info" }, [
          el("div", { class: "hero-meta" }, [
            t.year ? el("span", { class: "meta-pill", text: t.year }) : null,
            t.rating ? el("span", { class: "meta-pill" }, [el("i", { class: "fa-solid fa-star star" }), ` ${t.rating}`]) : null,
            detail.runtime ? el("span", { class: "meta-pill", text: `${detail.runtime}m` }) : null,
            t.genres.length ? el("span", { text: t.genres.slice(0, 3).join(", ") }) : null,
            detail.status ? el("span", { text: detail.status }) : null
          ]),
          el("h1", { text: t.title }),
          detail.tagline ? el("p", { class: "hero-tagline", text: detail.tagline }) : null,
          el("p", { class: "overview", text: t.overview }),
          el("div", { class: "hero-actions" }, [
            playBtn,
            detail.trailerKey ? el("button", {
              class: "m3-btn m3-btn-tonal",
              "data-focusable": true,
              onClick: () => openTrailerModal(detail.trailerKey, t.title)
            }, [el("i", { class: "fa-brands fa-youtube" }), "Trailer"]) : null,
            makeWatchlistBtn(t),
            makeWatchedBtn(t, (w) => { if (w && removeCwBtn && removeCwBtn.isConnected) removeCwBtn.remove(); }),
            removeCwBtn,
            providers.length ? el("div", { class: "m3-btn-group" }, providers.map((p) =>
              el("button", { "data-focusable": true, onClick: () => playWithPlayer(t, resumeS, resumeE, p.id) }, [p.name])
            )) : null
          ])
        ])
      ])
    ]));
    rootMain.scrollTop = 0;

    if (t.mediaType === "tv" && detail.seasons.length > 0) {
      let activeSeason = detail.seasons.some((s) => s.number === resumeS) ? resumeS : detail.seasons[0].number;
      let seasonToken = 0;
      const seasonBar = el("div", { class: "chip-bar" });
      const epList = el("div", { class: "episode-list" });

      async function loadSeason(num) {
        const myToken = ++seasonToken;
        activeSeason = num;
        seasonBar.querySelectorAll(".m3-chip").forEach((c) => c.classList.toggle("active", Number(c.dataset.season) === num));
        clear(epList);
        epList.appendChild(el("div", { class: "spinner" }));
        const eps = await Xenon.hub.tmdb.getSeason(t.id, num);
        if (myToken !== seasonToken || !epList.isConnected) return;
        clear(epList);
        eps.forEach((ep, idx) => {
          const nextObj = eps[idx + 1];
          const hasNextSeason = !nextObj && detail.seasons.some((s) => s.number === num + 1);
          const nextEpMeta = nextObj
            ? { season: num, episode: nextObj.episode_number, name: nextObj.name || "" }
            : (hasNextSeason ? { season: num + 1, episode: 1, name: "" } : null);
          const nextEp = nextEpMeta
            ? () => playWithPlayer(t, nextEpMeta.season, nextEpMeta.episode, null, null, { episodeName: nextEpMeta.name })
            : null;

          const epWatched = Xenon.storage.isEpisodeWatched(t, num, ep.episode_number);
          const thumb = el("div", { class: "episode-thumb" }, [
            el("i", { class: "fa-solid fa-play" }),
            epWatched ? el("div", { class: "watched-badge" }, [el("i", { class: "fa-solid fa-check" })]) : null
          ]);
          if (ep.still_path) thumb.appendChild(makeSafeImg(Xenon.hub.tmdb.imgStill(ep.still_path), ep.name));

          epList.appendChild(el("button", {
            class: "episode-card",
            "data-focusable": true,
            onClick: () => playWithPlayer(t, num, ep.episode_number, null, nextEp, {
              episodeName: ep.name || "",
              nextEpisodeMeta: nextEpMeta
            })
          }, [
            thumb,
            el("div", { class: "episode-meta" }, [
              el("h4", { text: `${ep.episode_number}. ${ep.name || "Episode"}` }),
              el("p", { text: ep.overview || "" })
            ])
          ]));
        });
      }

      detail.seasons.forEach((s) => {
        seasonBar.appendChild(el("button", {
          class: `m3-chip ${s.number === activeSeason ? "active" : ""}`,
          "data-focusable": true,
          "data-season": s.number,
          onClick: () => loadSeason(s.number)
        }, [s.name]));
      });

      rootMain.appendChild(el("section", { class: "detail-section" }, [
        el("h2", { text: "Episodes" }),
        seasonBar,
        el("div", { style: { height: "0.95rem" } }),
        epList
      ]));
      loadSeason(activeSeason);
    }

    if (detail.cast.length > 0) {
      rootMain.appendChild(el("section", { class: "detail-section" }, [
        el("h2", { text: "Cast" }),
        el("div", { class: "cast-row" }, detail.cast.map((c, idx) => {
          const frame = el("div", { class: "cast-frame" }, [el("i", { class: "fa-solid fa-user" })]);
          if (c.profile_path) frame.appendChild(makeSafeImg(Xenon.hub.tmdb.imgProfile(c.profile_path), c.name, "", null, idx < 8));
          return el("div", { class: "cast-card" }, [
            frame,
            el("strong", { text: c.name }),
            el("span", { text: c.character || "" })
          ]);
        }))
      ]));
    }

    if (detail.recs.length > 0) {
      rootMain.appendChild(el("div", { style: { marginTop: "1.8rem" } }, [
        renderRow("More like this", detail.recs, (r) => showDetail(r))
      ]));
    }

    Xenon.focus.set(playBtn, false);
  }

  async function showHome() {
    setRailActive("home");
    navStack = [];
    const { el, clear } = Xenon.dom;
    clear(rootMain);

    if (!Xenon.hub.tmdb.hasKey()) {
      rootMain.appendChild(requireKeyPanel());
      Xenon.focus.focusFirst(rootMain);
      return;
    }

    rootMain.appendChild(el("div", { class: "state-panel", style: { minHeight: "65vh" } }, [el("div", { class: "spinner" })]));
    const rows = await Xenon.hub.tmdb.getHomeRows();
    clear(rootMain);

    if (!rows.length) {
      rootMain.appendChild(el("div", { class: "state-panel", style: { minHeight: "65vh" } }, [
        el("h3", { text: "Could not load catalog" }),
        el("p", { text: "Check your TMDB key in Settings." }),
        el("button", { class: "m3-btn m3-btn-filled", "data-focusable": true, onClick: () => Xenon.app.navigate("settings") }, [
          el("i", { class: "fa-solid fa-gear" }),
          "Settings"
        ])
      ]));
      Xenon.focus.focusFirst(rootMain);
      return;
    }

    const featured = rows[0].items[0];
    const playHeroBtn = el("button", {
      class: "m3-btn m3-btn-filled",
      "data-focusable": true,
      onClick: () => playWithPlayer(featured, 1, 1)
    }, [el("i", { class: "fa-solid fa-play" }), "Play"]);

    rootMain.appendChild(el("section", { class: "hero" }, [
      renderBackdrop(featured.backdrop, "hero-bg"),
      el("div", { class: "hero-content" }, [
        el("div", { class: "hero-meta" }, [
          featured.year ? el("span", { class: "meta-pill", text: featured.year }) : null,
          featured.rating ? el("span", { class: "meta-pill" }, [el("i", { class: "fa-solid fa-star star" }), ` ${featured.rating}`]) : null
        ]),
        el("h1", { class: "hero-title", text: featured.title }),
        el("p", { class: "hero-overview", text: featured.overview }),
        el("div", { class: "hero-actions" }, [
          playHeroBtn,
          el("button", { class: "m3-btn m3-btn-tonal", "data-focusable": true, onClick: () => showDetail(featured) }, [
            el("i", { class: "fa-solid fa-circle-info" }),
            "Details"
          ]),
          makeWatchlistBtn(featured)
        ])
      ])
    ]));

    const stack = el("div", { class: "rows-stack" });
    let eagerRowsLeft = 2;
    const cw = Xenon.storage.getHubProgress();
    if (cw.length) {
      stack.appendChild(renderRow("Continue watching", cw, (i) => showDetail(i), {
        isContinueWatching: true,
        hint: "Yellow to remove",
        eager: eagerRowsLeft-- > 0
      }));
    }
    const wl = Xenon.storage.getHubWatchlist();
    if (wl.length) stack.appendChild(renderRow("Watchlist", wl, (i) => showDetail(i), { eager: eagerRowsLeft-- > 0 }));
    rows.forEach((r) => stack.appendChild(renderRow(r.label, r.items, (i) => showDetail(i), { eager: eagerRowsLeft-- > 0 })));
    rootMain.appendChild(stack);
    showHubColorHint();
    Xenon.focus.set(playHeroBtn, false);
  }

  async function showBrowse(type) {
    setRailActive(type === "movie" ? "movies" : "tv");
    navStack = [];
    const { el, clear } = Xenon.dom;
    clear(rootMain);
    if (!Xenon.hub.tmdb.hasKey()) {
      rootMain.appendChild(requireKeyPanel());
      Xenon.focus.focusFirst(rootMain);
      return;
    }

    const genres = type === "movie" ? Xenon.hub.tmdb.MOVIE_GENRES : Xenon.hub.tmdb.TV_GENRES;
    let selectedGenre = 0;
    let sortBy = "popularity.desc";

    const contentHost = el("div");
    const genreBar = el("div", { class: "chip-bar" });
    const sortBar = el("div", { class: "m3-btn-group" });
    let browseToken = 0;

    async function loadContent() {
      const myToken = ++browseToken;
      clear(contentHost);
      contentHost.appendChild(el("div", { class: "state-panel", style: { minHeight: "40vh" } }, [el("div", { class: "spinner" })]));
      if (selectedGenre === 0 && sortBy === "popularity.desc") {
        const rows = await Xenon.hub.tmdb.getBrowseRows(type);
        if (myToken !== browseToken || !contentHost.isConnected) return;
        clear(contentHost);
        const stack = el("div", { class: "rows-stack" });
        rows.forEach((r) => stack.appendChild(renderRow(r.label, r.items, (i) => showDetail(i))));
        contentHost.appendChild(stack);
      } else {
        const items = await Xenon.hub.tmdb.discover(type, selectedGenre, sortBy);
        if (myToken !== browseToken || !contentHost.isConnected) return;
        clear(contentHost);
        const grid = el("div", { class: "poster-grid", style: { padding: "0.8rem 3.2rem 2rem" } });
        items.forEach((i) => grid.appendChild(renderPosterCard(i, () => showDetail(i))));
        contentHost.appendChild(grid);
      }
    }

    genres.forEach((g) => {
      genreBar.appendChild(el("button", {
        class: `m3-chip ${g.id === 0 ? "active" : ""}`,
        "data-focusable": true,
        "data-genre": g.id,
        onClick: () => {
          selectedGenre = g.id;
          genreBar.querySelectorAll(".m3-chip").forEach((c) => c.classList.toggle("active", Number(c.dataset.genre) === g.id));
          loadContent();
        }
      }, [g.name]));
    });

    const sorts = [
      { id: "popularity.desc", label: "Popular" },
      { id: "vote_average.desc", label: "Top rated" },
      { id: type === "movie" ? "primary_release_date.desc" : "first_air_date.desc", label: "Newest" }
    ];
    sorts.forEach((s) => {
      sortBar.appendChild(el("button", {
        class: s.id === sortBy ? "active" : "",
        "data-focusable": true,
        "data-sort": s.id,
        onClick: () => {
          sortBy = s.id;
          sortBar.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.sort === s.id));
          loadContent();
        }
      }, [s.label]));
    });

    rootMain.appendChild(el("div", { class: "subpage", style: { paddingBottom: "0.4rem" } }, [
      el("div", { class: "subpage-header" }, [
        el("h1", { text: type === "movie" ? "Movies" : "Series" }),
        sortBar
      ])
    ]));
    rootMain.appendChild(el("div", { class: "filter-strip" }, [genreBar]));
    rootMain.appendChild(contentHost);
    loadContent();
    Xenon.focus.focusFirst(rootMain);
  }

  async function showAnime() {
    setRailActive("anime");
    navStack = [];
    const { el, clear } = Xenon.dom;
    clear(rootMain);
    rootMain.appendChild(el("div", { class: "state-panel", style: { minHeight: "65vh" } }, [el("div", { class: "spinner" })]));
    const items = await Xenon.hub.anilist.getTrending();
    clear(rootMain);

    const input = el("input", { class: "m3-input", type: "text", "data-focusable": true, placeholder: "Search anime" });
    const grid = el("div", { class: "poster-grid" });
    items.forEach((i) => grid.appendChild(renderPosterCard(i, () => showAnimeDetail(i))));

    async function runSearch() {
      const q = input.value.trim();
      clear(grid);
      if (!q) {
        items.forEach((i) => grid.appendChild(renderPosterCard(i, () => showAnimeDetail(i))));
        return;
      }
      grid.appendChild(el("div", { class: "spinner" }));
      const found = await Xenon.hub.anilist.search(q);
      clear(grid);
      found.forEach((i) => grid.appendChild(renderPosterCard(i, () => showAnimeDetail(i))));
    }
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runSearch(); } });

    rootMain.appendChild(el("div", { class: "subpage" }, [
      el("div", { class: "subpage-header" }, [el("h1", { text: "Anime" })]),
      el("div", { class: "search-bar" }, [
        input,
        el("button", { class: "m3-btn m3-btn-filled", "data-focusable": true, onClick: runSearch }, [
          el("i", { class: "fa-solid fa-magnifying-glass" }),
          "Search"
        ])
      ]),
      grid
    ]));
    Xenon.focus.focusFirst(rootMain);
  }

  function showSearch() {
    setRailActive("search");
    navStack = [];
    const { el, clear, debounce } = Xenon.dom;
    clear(rootMain);
    if (!Xenon.hub.tmdb.hasKey()) {
      rootMain.appendChild(requireKeyPanel());
      Xenon.focus.focusFirst(rootMain);
      return;
    }

    let typeFilter = "all";
    const input = el("input", { class: "m3-input", type: "text", "data-focusable": true, placeholder: "Search movies and series" });
    const grid = el("div", { class: "poster-grid" });

    let searchToken = 0;

    async function runSearch() {
      const myToken = ++searchToken;
      const q = input.value.trim();
      if (!q) { clear(grid); return; }
      clear(grid);
      grid.appendChild(el("div", { class: "spinner" }));
      const items = await Xenon.hub.tmdb.search(q, typeFilter);
      if (myToken !== searchToken || !grid.isConnected) return;
      clear(grid);
      if (!items.length) {
        grid.appendChild(el("p", { style: { color: "var(--md-sys-color-on-surface-variant)" }, text: "No results found." }));
        return;
      }
      items.forEach((i) => grid.appendChild(renderPosterCard(i, () => showDetail(i))));
    }

    const filterGroup = el("div", { class: "m3-btn-group" }, [
      { id: "all", label: "All" },
      { id: "movie", label: "Movies" },
      { id: "tv", label: "Series" }
    ].map((f) => el("button", {
      class: f.id === "all" ? "active" : "",
      "data-focusable": true,
      "data-filter": f.id,
      onClick: () => {
        typeFilter = f.id;
        filterGroup.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.filter === f.id));
        runSearch();
      }
    }, [f.label])));

    input.addEventListener("input", debounce(runSearch, 420));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runSearch(); } });

    rootMain.appendChild(el("div", { class: "subpage" }, [
      el("div", { class: "subpage-header" }, [el("h1", { text: "Search" }), filterGroup]),
      el("div", { class: "search-bar" }, [
        input,
        el("button", {
          class: "m3-btn m3-btn-tonal",
          "data-focusable": true,
          onClick: () => { input.value = ""; clear(grid); input.focus(); }
        }, [el("i", { class: "fa-solid fa-xmark" })]),
        el("button", { class: "m3-btn m3-btn-filled", "data-focusable": true, onClick: runSearch }, [
          el("i", { class: "fa-solid fa-magnifying-glass" }),
          "Search"
        ])
      ]),
      grid
    ]));
    Xenon.focus.set(input, false);
  }

  function showWatchlist() {
    setRailActive("watchlist");
    navStack = [];
    const { el, clear } = Xenon.dom;
    clear(rootMain);
    const items = Xenon.storage.getHubWatchlist();
    if (!items.length) {
      rootMain.appendChild(el("div", { class: "state-panel", style: { minHeight: "65vh" } }, [
        el("i", { class: "fa-regular fa-bookmark", style: { fontSize: "2.4rem", opacity: "0.6" } }),
        el("h3", { text: "Nothing saved yet" }),
        el("p", { text: "Save movies or series to find them here." })
      ]));
      return;
    }
    const grid = el("div", { class: "poster-grid" });
    items.forEach((i) => grid.appendChild(renderPosterCard(i, () => showDetail(i))));
    rootMain.appendChild(el("div", { class: "subpage" }, [
      el("div", { class: "subpage-header" }, [el("h1", { text: "Saved" })]),
      grid
    ]));
    Xenon.focus.focusFirst(rootMain);
  }

  function goBack() {
    if (navStack.length > 0) {
      navStack.pop();
      if (navStack.length > 0) return showDetail(navStack[navStack.length - 1].item, false);
      if (activeTab === "movies") return showBrowse("movie");
      if (activeTab === "tv") return showBrowse("tv");
      if (activeTab === "anime") return showAnime();
      if (activeTab === "search") return showSearch();
      if (activeTab === "watchlist") return showWatchlist();
      return showHome();
    }
    Xenon.app.navigate("launcher");
  }

  function railButton(faClass, label, tab, onClick) {
    const { el } = Xenon.dom;
    return el("button", {
      class: `rail-btn ${tab === "home" ? "active" : ""}`,
      "data-focusable": true,
      "data-tab": tab || undefined,
      onClick
    }, [
      el("div", { class: "ico-wrap" }, [el("i", { class: faClass })]),
      label
    ]);
  }

  Xenon.views.hub = {
    saveReturnState() {
      try {
        sessionStorage.setItem("xenon_hub_return", JSON.stringify({
          tab: activeTab,
          detail: navStack.length ? navStack[navStack.length - 1].item : null
        }));
      } catch (_) {}
    },

    mount(container, params) {
      const { el } = Xenon.dom;
      const settings = Xenon.storage.getSettings();
      rootMain = el("main", { class: "hub-main" });

      const pendingUpdates = Xenon.extensions && typeof Xenon.extensions.getPendingUpdatesCount === "function"
        ? Xenon.extensions.getPendingUpdatesCount()
        : 0;
      const addonsRailBtn = railButton("fa-solid fa-puzzle-piece", "Addons", null, () => Xenon.app.navigate("extensions"));
      if (pendingUpdates > 0) {
        const icoWrap = addonsRailBtn.querySelector(".ico-wrap");
        if (icoWrap) icoWrap.appendChild(el("span", { class: "badge-dot" }));
      }

      railEl = el("nav", { class: "hub-rail" }, [
        el("img", { class: "rail-wordmark", src: "assets/xenonplus-mark.svg", alt: "Xenon+" }),
        railButton("fa-solid fa-house", "Home", "home", showHome),
        railButton("fa-solid fa-film", "Movies", "movies", () => showBrowse("movie")),
        railButton("fa-solid fa-tv", "Series", "tv", () => showBrowse("tv")),
        settings.anilistEnabled ? railButton("fa-solid fa-wand-magic-sparkles", "Anime", "anime", showAnime) : null,
        railButton("fa-solid fa-magnifying-glass", "Search", "search", showSearch),
        railButton("fa-solid fa-bookmark", "Saved", "watchlist", showWatchlist),
        el("div", { class: "rail-spacer" }),
        addonsRailBtn,
        railButton("fa-solid fa-gear", "Settings", null, () => Xenon.app.navigate("settings")),
        railButton("fa-solid fa-arrow-left", "Back", null, () => Xenon.app.navigate("launcher"))
      ]);

      container.appendChild(el("div", { class: "hub-shell" }, [railEl, rootMain]));

      const restore = params && params.restore;
      if (restore && restore.detail) {
        setRailActive(restore.tab || "home");
        showDetail(restore.detail);
      } else if (restore && restore.tab === "movies") {
        showBrowse("movie");
      } else if (restore && restore.tab === "tv") {
        showBrowse("tv");
      } else if (restore && restore.tab === "anime") {
        showAnime();
      } else if (restore && restore.tab === "search") {
        showSearch();
      } else if (restore && restore.tab === "watchlist") {
        showWatchlist();
      } else {
        showHome();
      }
    },

    unmount() {
      clearHubColorHint();
      if (Xenon.cursor && Xenon.cursor.isEnabled()) Xenon.cursor.disable();
      closeModalIfOpen();
      Xenon.hub.playerManager.close();
      rootMain = null;
      railEl = null;
      navStack = [];
    },

    onAction(action) {
      if (Xenon.hub.playerManager.isOpen()) {
        return Xenon.hub.playerManager.onAction(action);
      }
      if (action === "yellow" && activeTab === "home") {
        const cur = Xenon.focus.getCurrent();
        if (cur && cur.dataset && cur.dataset.cwKey) {
          Xenon.storage.removeHubProgress({ mediaType: cur.dataset.mediaType, id: cur.dataset.mediaId });
          Xenon.toast.show("Removed from Continue watching", "info", 1600);
          showHome();
          return true;
        }
      }
      if (action === "green") {
        Xenon.cursor.toggle();
        return true;
      }
      if (action === "blue") {
        Xenon.app.navigate("launcher");
        return true;
      }
      return false;
    },

    onBack() {
      if (closeModalIfOpen()) return;
      if (Xenon.hub.playerManager.isOpen()) {
        Xenon.hub.playerManager.close();
        return;
      }
      goBack();
    }
  };
})();
