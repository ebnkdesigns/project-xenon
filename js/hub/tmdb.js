/* Xenon+ — TMDB v3/v4 API Client with genre discover, videos/trailers & richer rows */
window.Xenon = window.Xenon || {};
Xenon.hub = Xenon.hub || {};

(function () {
  const BASE = "https://api.themoviedb.org/3";
  const IMG_POSTER = "https://image.tmdb.org/t/p/w342";
  const IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";
  const IMG_STILL = "https://image.tmdb.org/t/p/w500";
  const IMG_PROFILE = "https://image.tmdb.org/t/p/w185";

  const MOVIE_GENRES = [
    { id: 0, name: "All" },
    { id: 28, name: "Action" },
    { id: 35, name: "Comedy" },
    { id: 878, name: "Sci-Fi" },
    { id: 27, name: "Horror" },
    { id: 18, name: "Drama" },
    { id: 53, name: "Thriller" },
    { id: 16, name: "Animation" },
    { id: 12, name: "Adventure" },
    { id: 80, name: "Crime" }
  ];

  const TV_GENRES = [
    { id: 0, name: "All" },
    { id: 10759, name: "Action & Adventure" },
    { id: 35, name: "Comedy" },
    { id: 10765, name: "Sci-Fi & Fantasy" },
    { id: 18, name: "Drama" },
    { id: 80, name: "Crime" },
    { id: 9648, name: "Mystery" },
    { id: 16, name: "Animation" },
    { id: 99, name: "Documentary" }
  ];

  function getKey() {
    return (Xenon.storage.getSettings().tmdbApiKey || "").trim();
  }

  function isBearerToken(key) {
    return key.length > 60 && key.includes(".");
  }

  const MEM_TTL_MS = 15 * 60 * 1000;
  const DISK_TTL_MS = 30 * 60 * 1000;
  const DISK_PREFIX = "xenon_tmdb_c1:";
  const MAX_DISK_ENTRIES = 48;
  const cache = new Map();

  function readDiskCache(key) {
    try {
      const raw = localStorage.getItem(DISK_PREFIX + key);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry || typeof entry.at !== "number") return null;
      if (Date.now() - entry.at > DISK_TTL_MS) {
        localStorage.removeItem(DISK_PREFIX + key);
        return null;
      }
      return entry.data;
    } catch (_) {
      return null;
    }
  }

  function pruneDiskCache() {
    try {
      const entries = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(DISK_PREFIX) !== 0) continue;
        let at = 0;
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || "{}");
          at = typeof parsed.at === "number" ? parsed.at : 0;
        } catch (_) {}
        entries.push({ k, at });
      }
      if (entries.length <= MAX_DISK_ENTRIES) return;
      entries.sort((a, b) => a.at - b.at);
      const drop = entries.length - MAX_DISK_ENTRIES;
      for (let j = 0; j < drop; j++) localStorage.removeItem(entries[j].k);
    } catch (_) {}
  }

  function writeDiskCache(key, data) {
    try {
      const payload = JSON.stringify({ at: Date.now(), data });
      if (payload.length > 180000) return;
      localStorage.setItem(DISK_PREFIX + key, payload);
      pruneDiskCache();
    } catch (_) {
      // Storage full — evict old TMDB cache entries once and retry quietly
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.indexOf(DISK_PREFIX) === 0) localStorage.removeItem(k);
        }
        const retryPayload = JSON.stringify({ at: Date.now(), data });
        if (retryPayload.length <= 180000) localStorage.setItem(DISK_PREFIX + key, retryPayload);
      } catch (__) {}
    }
  }

  async function rawGet(path, params = {}) {
    const key = getKey();
    if (!key) return null;
    const qs = new URLSearchParams({ language: "en-US", ...params });
    const cacheKey = `${path}?${qs.toString()}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < MEM_TTL_MS) return hit.data;

    const diskHit = readDiskCache(cacheKey);
    if (diskHit) {
      if (cache.size > 120) cache.clear();
      cache.set(cacheKey, { at: Date.now(), data: diskHit });
      return diskHit;
    }

    const headers = { Accept: "application/json" };
    if (isBearerToken(key)) headers.Authorization = `Bearer ${key}`;
    else qs.set("api_key", key);
    try {
      const res = await fetch(`${BASE}${path}?${qs.toString()}`, { headers });
      if (!res.ok) return null;
      const data = await res.json();
      if (cache.size > 120) cache.clear();
      cache.set(cacheKey, { at: Date.now(), data });
      writeDiskCache(cacheKey, data);
      return data;
    } catch (_) {
      return null;
    }
  }

  function normalize(o, forcedType) {
    if (!o) return null;
    const mediaType = forcedType || o.media_type || (o.first_air_date ? "tv" : "movie");
    const date = o.release_date || o.first_air_date || "";
    return {
      id: o.id,
      tmdbId: o.id,
      mediaType,
      title: o.title || o.name || o.original_title || o.original_name || "Untitled",
      overview: o.overview || "",
      year: date ? String(date).slice(0, 4) : "",
      rating: o.vote_average ? Number(o.vote_average).toFixed(1) : "",
      poster: o.poster_path ? IMG_POSTER + o.poster_path : "",
      backdrop: o.backdrop_path ? IMG_BACKDROP + o.backdrop_path : "",
      genres: Array.isArray(o.genres) ? o.genres.map((g) => g.name) : []
    };
  }

  Xenon.hub.tmdb = {
    hasKey: () => getKey().length > 8,
    MOVIE_GENRES,
    TV_GENRES,
    rawGet,
    normalize,
    imgStill: (p) => (p ? IMG_STILL + p : ""),
    imgProfile: (p) => (p ? IMG_PROFILE + p : ""),

    async getHomeRows() {
      const defs = [
        { label: "Trending today", path: "/trending/all/day" },
        { label: "Popular movies", path: "/movie/popular", type: "movie" },
        { label: "Popular series", path: "/tv/popular", type: "tv" },
        { label: "Action hits", path: "/discover/movie", params: { with_genres: "28", sort_by: "popularity.desc" }, type: "movie" },
        { label: "Sci-Fi & Fantasy", path: "/discover/tv", params: { with_genres: "10765", sort_by: "popularity.desc" }, type: "tv" },
        { label: "Comedy favorites", path: "/discover/movie", params: { with_genres: "35", sort_by: "popularity.desc" }, type: "movie" },
        { label: "Top rated movies", path: "/movie/top_rated", type: "movie" },
        { label: "Top rated series", path: "/tv/top_rated", type: "tv" },
        { label: "Coming soon", path: "/movie/upcoming", type: "movie" }
      ];
      const out = await Promise.all(defs.map(async (d) => {
        const data = await rawGet(d.path, d.params || {});
        const items = data && Array.isArray(data.results)
          ? data.results.filter((x) => x.media_type !== "person").map((x) => normalize(x, d.type)).filter(Boolean)
          : [];
        return { label: d.label, items };
      }));
      return out.filter((r) => r.items.length > 0);
    },

    async getBrowseRows(type) {
      const defs = type === "movie"
        ? [
            { label: "Trending movies", path: "/trending/movie/week" },
            { label: "Now playing", path: "/movie/now_playing" },
            { label: "Popular movies", path: "/movie/popular" },
            { label: "Top rated movies", path: "/movie/top_rated" },
            { label: "Upcoming", path: "/movie/upcoming" }
          ]
        : [
            { label: "Trending series", path: "/trending/tv/week" },
            { label: "Airing today", path: "/tv/airing_today" },
            { label: "Popular series", path: "/tv/popular" },
            { label: "On the air", path: "/tv/on_the_air" },
            { label: "Top rated series", path: "/tv/top_rated" }
          ];
      const out = await Promise.all(defs.map(async (d) => {
        const data = await rawGet(d.path);
        const items = data && Array.isArray(data.results)
          ? data.results.map((x) => normalize(x, type)).filter(Boolean)
          : [];
        return { label: d.label, items };
      }));
      return out.filter((r) => r.items.length > 0);
    },

    async discover(type, genreId, sortBy = "popularity.desc") {
      const params = { sort_by: sortBy, include_adult: "false", "vote_count.gte": sortBy.includes("vote_average") ? "150" : "20" };
      if (genreId > 0) params.with_genres = String(genreId);
      const data = await rawGet(`/discover/${type}`, params);
      return data && Array.isArray(data.results)
        ? data.results.map((x) => normalize(x, type)).filter(Boolean)
        : [];
    },

    async search(query, typeFilter = "all") {
      const path = typeFilter === "movie" ? "/search/movie" : (typeFilter === "tv" ? "/search/tv" : "/search/multi");
      const data = await rawGet(path, { query, include_adult: "false" });
      if (!data || !Array.isArray(data.results)) return [];
      const forced = typeFilter === "all" ? null : typeFilter;
      return data.results
        .filter((x) => forced || x.media_type === "movie" || x.media_type === "tv")
        .map((x) => normalize(x, forced || x.media_type))
        .filter(Boolean);
    },

    async getDetails(mediaType, id) {
      const data = await rawGet(`/${mediaType}/${id}`, {
        append_to_response: "credits,recommendations,external_ids,videos"
      });
      if (!data) return null;
      const item = normalize(data, mediaType);
      const seasons = Array.isArray(data.seasons)
        ? data.seasons
            .filter((s) => s.season_number > 0 && s.episode_count > 0)
            .map((s) => ({ number: s.season_number, name: s.name || `Season ${s.season_number}`, count: s.episode_count }))
        : [];
      const cast = data.credits && Array.isArray(data.credits.cast) ? data.credits.cast.slice(0, 14) : [];
      const recs = data.recommendations && Array.isArray(data.recommendations.results)
        ? data.recommendations.results.slice(0, 14).map((x) => normalize(x, mediaType)).filter(Boolean)
        : [];
      const vids = data.videos && Array.isArray(data.videos.results) ? data.videos.results : [];
      const trailer = vids.find((v) => v.site === "YouTube" && v.type === "Trailer")
        || vids.find((v) => v.site === "YouTube")
        || null;
      return {
        item,
        raw: data,
        imdb: data.imdb_id || (data.external_ids && data.external_ids.imdb_id) || "",
        runtime: data.runtime || 0,
        status: data.status || "",
        tagline: data.tagline || "",
        trailerKey: trailer ? trailer.key : "",
        seasons,
        cast,
        recs
      };
    },

    async getSeason(tvId, seasonNumber) {
      const data = await rawGet(`/tv/${tvId}/season/${seasonNumber}`);
      return data && Array.isArray(data.episodes) ? data.episodes : [];
    }
  };
})();
