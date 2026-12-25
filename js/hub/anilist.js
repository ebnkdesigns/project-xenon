/* Option 4 — Optional AniList GraphQL Client (enabled via Settings) */
window.Xenon = window.Xenon || {};
Xenon.hub = Xenon.hub || {};

(function () {
  const ENDPOINT = "https://graphql.anilist.co";

  async function query(gql, variables = {}) {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: gql, variables })
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json && json.data ? json.data : null;
    } catch (_) {
      return null;
    }
  }

  function normalize(m) {
    return {
      id: m.id,
      anilistId: m.id,
      mediaType: "anime",
      title: (m.title && (m.title.english || m.title.romaji || m.title.native)) || "Untitled Anime",
      overview: (m.description || "").replace(/<[^>]+>/g, ""),
      year: m.seasonYear ? String(m.seasonYear) : "",
      rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : "",
      poster: (m.coverImage && (m.coverImage.large || m.coverImage.medium)) || "",
      backdrop: m.bannerImage || (m.coverImage && m.coverImage.extraLarge) || "",
      episodesCount: m.episodes || 12
    };
  }

  const FIELDS = `
    id
    title { romaji english native }
    description(asHtml: false)
    seasonYear
    averageScore
    episodes
    coverImage { large medium extraLarge }
    bannerImage
  `;

  Xenon.hub.anilist = {
    async getTrending() {
      const data = await query(`query { Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC) { ${FIELDS} } } }`);
      return data && data.Page && data.Page.media ? data.Page.media.map(normalize) : [];
    },
    async search(text) {
      const data = await query(
        `query ($search: String) { Page(perPage: 20) { media(type: ANIME, search: $search, sort: POPULARITY_DESC) { ${FIELDS} } } }`,
        { search: text }
      );
      return data && data.Page && data.Page.media ? data.Page.media.map(normalize) : [];
    }
  };
})();
