# Xenon Extensions Guide

Learn how to create **addons**, **plugins**, and **bundles** for **Xenon**.

---

## Concepts

| Type | Folder | Purpose |
| :--- | :--- | :--- |
| **Addon** (`"type": "addon"`) | `addons/*.json` | Launcher portal tile (either a TV-friendly site or a desktop web page). |
| **Plugin** (`"type": "plugin"`) | `plugins/*.json` | Video player definition used inside **Xenon+**. |
| **Bundle** (`"type": "bundle"`) | `bundle.json` | Master index listing addons and plugins so users can pick what to install, update, edit, or remove in Xenon. |

> Xenon's **Addons & Plugins** manager only accepts **`bundle.json`** URLs.

---

## Standard Tags

Xenon shows tag pills in the bundle picker and installed lists so users immediately know what each entry offers:

| Tag | Meaning |
| :--- | :--- |
| `free` | Free to use |
| `freemium` | Free tier / select titles available; subscription unlocks full catalog |
| `paid` | Requires a paid subscription |
| `tv support` | Dedicated TV / D-pad remote interface (`"kind": "tv"`) |
| `uses cursor` | Desktop web page that enables the remote cursor by default (**never** used on `tv support` addons) |
| `movies`, `series`, `anime`, `resume`, `persian` | Optional content & feature descriptors |

---

## Creating an Addon (`addons/<id>.json`)

```json
{
  "type": "addon",
  "id": "example-tv",
  "name": "Example TV",
  "sub": "Short tagline shown on the tile",
  "description": "Longer description shown inside the bundle picker.",
  "kind": "tv",
  "version": "1.0.0",
  "author": "your-name",
  "homepage": "https://example.com/",
  "url": "https://tv.example.com/",
  "zoom": 1.0,
  "cursorMode": "off",
  "icon": "fa-solid fa-tv",
  "iconUrl": "../assets/logo.svg",
  "color": "#fcaf16",
  "tier": "freemium",
  "tags": ["freemium", "tv support", "movies", "series"],
  "languages": ["en"],
  "regions": ["global"],
  "features": ["movies", "series", "tv-layout", "remote-dpad"],
  "requiresAccount": true,
  "updatedAt": "2026-12-25",
  "notes": "Optional extra details for users."
}
```

### Addon Field Reference

| Field | Required | Values / Notes |
| :--- | :---: | :--- |
| `type` | Yes | Must be `"addon"`. |
| `id` | Yes | Unique lowercase slug (e.g. `example-tv`, `my-site`). |
| `name` | Yes | Display title. |
| `url` | Yes | Launch URL (`http://` or `https://`). Prefer the TV UI URL when available. |
| `kind` | Yes | `"tv"` (TV/remote friendly) or `"page"` (desktop web page). |
| `zoom` | No | Native WebView zoom factor (default `1.0`). |
| `cursorMode` | No | `"off"`, `"on"`, or `"outside-tv"` (turns cursor on automatically when leaving `/tv/`). |
| `icon` | No | Any bundled Font Awesome 6 class (e.g. `"fa-solid fa-film"`) or `"cat-head"`. |
| `iconUrl` | No | Optional custom logo URL (relative to the addon JSON or absolute `http(s)://`, e.g. `"../assets/logo.svg"`). Falls back to `icon` if offline. |
| `tier` | No | `"free"`, `"freemium"`, or `"paid"`. |
| `tags` | No | Array of lowercase tags (see [Standard Tags](#standard-tags)). |
| `color` | No | Single brand hex color (e.g. `"#fcaf16"`). Xenon automatically generates the full Material 3 Expressive dark tile gradient, focus ring, subtitle, lighter icon background, and darker icon tint. |
| `theme` | No | Optional manual overrides (`bg`, `fg`, `sub`, `chipBg`, `chipFg`, `ring`) if you don't want auto-generated colors. |
| `sub` | No | Short subtitle on the launcher tile. |
| `description` | No | Description shown in the bundle picker. |
| `languages` / `regions` / `features` | No | Helpful metadata arrays. |
| `requiresAccount` | No | `true` if users must sign in. |
| `author` / `homepage` / `updatedAt` / `notes` | No | Attribution and maintenance metadata. |

---

## Creating a Plugin (`plugins/<id>.json`)

```json
{
  "type": "plugin",
  "id": "example-player",
  "name": "Example Player",
  "description": "Short summary of the player.",
  "version": "1.0.0",
  "author": "your-name",
  "homepage": "https://player.example.com",
  "origins": ["https://player.example.com"],
  "allow": "autoplay *; fullscreen *; encrypted-media; picture-in-picture",
  "protocol": "none",
  "supportsAnime": false,
  "movie": "https://player.example.com/movie/{tmdbId}",
  "tv": "https://player.example.com/tv/{tmdbId}/{season}/{episode}",
  "anime": "https://player.example.com/anime/{anilistId}/{episode}",
  "progressParam": "t",
  "tier": "free",
  "tags": ["free", "movies", "series"],
  "features": ["movies", "series"],
  "languages": ["en"],
  "updatedAt": "2026-12-25",
  "notes": "Optional notes about events or limitations."
}
```

### Supported URL Placeholders

- `{tmdbId}` — TMDB movie or TV ID
- `{anilistId}` — AniList ID (for `anime` route)
- `{season}` — Season number
- `{episode}` — Episode number
- `{color}` — Accent hex without `#` (`11a8a4`)

### Supported Player Protocols

- `"event-v1"` — `postMessage` event-based playback/progress protocol
- `"json-v1"` — `postMessage` JSON progress protocol
- `"none"` — Plain embed player (no external events required)

---

## Creating & Updating a Bundle (`bundle.json`)

A `bundle.json` lists your addons and plugins with relative or absolute JSON URLs:

```json
{
  "type": "bundle",
  "id": "yourname.my-bundle",
  "name": "My Extensions Bundle",
  "version": "1.0.0",
  "updatedAt": "2026-12-25",
  "description": "My custom addons and Xenon+ players.",
  "addons": [
    {
      "id": "example-tv",
      "name": "Example TV",
      "kind": "tv",
      "version": "1.0.0",
      "url": "addons/example-tv.json",
      "cursorMode": "off",
      "tier": "freemium",
      "tags": ["freemium", "tv support", "movies", "series"],
      "description": "Example TV portal"
    }
  ],
  "plugins": [
    {
      "id": "example-player",
      "name": "Example Player",
      "version": "1.0.0",
      "url": "plugins/example-player.json",
      "tier": "free",
      "tags": ["free", "movies", "series"],
      "description": "Example video player"
    }
  ]
}
```

### Hosting Your Own Bundle

1. Host `bundle.json`, `addons/`, and `plugins/` in a public GitHub repo (or any HTTPS static host).
2. In Xenon, open **Addons & Plugins** and paste your raw `bundle.json` URL:
   ```text
   https://raw.githubusercontent.com/<user>/<repo>/main/bundle.json
   ```
3. Saved bundles appear in the **Bundles** section where you can **Update** (refetch installed items), **Edit** (rename, change URL, or manage installed items), or **Remove** (keep items or delete everything from that bundle).

---

## Community Extensions Repository

If you prefer using an existing community bundle or want to request a new addon/plugin without writing JSON yourself:

- **Repository:** [ebnkdesigns/xenon-extensions](https://github.com/ebnkdesigns/xenon-extensions)
- **Auto-bundle script:** `python3 scripts/build-bundle.py` (validates every JSON, enforces tag rules, and regenerates `bundle.json` automatically)
- **Request an Addon:** [Open an addon request](https://github.com/ebnkdesigns/xenon-extensions/issues/new?template=addon-request.yml)
- **Request a Plugin:** [Open a plugin request](https://github.com/ebnkdesigns/xenon-extensions/issues/new?template=plugin-request.yml)
