<div align="center">

<img src="assets/icon.png" alt="Xenon" width="96" />

# Xenon

**Clean, easy-to-use streaming UI for movies, TV shows, and anime on Samsung TVs.**

[![Build Tizen TPK](https://github.com/QuarkLabsHQ/project-xenon/actions/workflows/build-tpk.yml/badge.svg)](https://github.com/QuarkLabsHQ/project-xenon/actions/workflows/build-tpk.yml)
![Platform](https://img.shields.io/badge/platform-Samsung%20Tizen%20TV-00a8e1)
![Package](https://img.shields.io/badge/package-.tpk%20%28.NET%208%29-0c545b)
![License](https://img.shields.io/badge/license-MIT-1b5e3c)

</div>

---

## Screenshots

<div align="center">
  <img src="docs/screenshots/launcher.png" alt="Xenon Launcher" width="100%" />
</div>

| Xenon+ Home | Xenon+ Title Details |
| :---: | :---: |
| <img src="docs/screenshots/xenon-plus-home.png" alt="Xenon+ Home" width="100%" /> | <img src="docs/screenshots/xenon-plus-detail.png" alt="Xenon+ Detail Page" width="100%" /> |

| Addons & Plugins | Settings |
| :---: | :---: |
| <img src="docs/screenshots/addons.png" alt="Addons & Plugins" width="100%" /> | <img src="docs/screenshots/settings.png" alt="Xenon Settings" width="100%" /> |

| Auto-open Dialog |
| :---: |
| <img src="docs/screenshots/auto-open-dialog.png" alt="Auto-open on launch dialog" width="50%" /> |

---

## What's Inside

- **Launcher** — Clean dark Material 3 Expressive bento UI with a live clock, customizable tiles, and optional startup auto-open.
- **Xenon+** — Aurora teal library powered by **TMDB** (plus optional **AniList** anime tab):
  - Trending, popular, top-rated, genre, and coming-soon carousels
  - Genre filter chips & sort controls (`Popular`, `Top rated`, `Newest`)
  - Live debounced search with `All / Movies / Series` filters
  - Official YouTube trailers, cast row, episode picker, watchlist, and continue watching
  - Multi-player switcher & auto-fallback powered by user-installed **plugins**
- **Addons & Plugins** — Xenon ships with **no built-in streaming sources or preset players**. You control everything by loading a `bundle.json` URL in **Addons & Plugins** and picking which items to install.
- **Native Remote Cursor** — Drawn directly over the top-level `Tizen.NUI.BaseComponents.WebView` (no iframes) with D-pad movement, edge auto-scroll, and JavaScript hover/click injection.
- **Fully Offline Assets** — Bundled **Google Sans Flex** variable font, **Font Awesome Free 6.7.2** webfonts, and custom SVG brand marks.

---

## Addons & Plugins

Open **Addons & Plugins** (puzzle icon on the launcher, **Xenon+** rail, or **Settings**) and paste a **`bundle.json`** URL. Only bundle JSON files are accepted; after loading a bundle, pick which **addons** and **plugins** to install. Saved bundles can be **updated** (re-fetches installed items), **edited** (rename, change URL, or manage installed items), or **removed** (keep items or delete all items from that bundle).

- **Addons** — TV-supporting sites and web pages shown as tiles on the launcher. Each addon controls its own URL, zoom factor, theme, icon, and cursor behavior (`off`, `on`, or `outside-tv` — automatically enabling the cursor when navigating outside `/tv/`).
- **Plugins** — Video player definitions used inside **Xenon+** with configurable URL templates and auto-fallback ordering.

### Where to Find Bundles & Create Your Own

You can use any compatible `bundle.json` you host or find online — including the community bundle at **[QuarkLabsHQ/xenon-extensions](https://github.com/QuarkLabsHQ/xenon-extensions)**:

```text
https://raw.githubusercontent.com/QuarkLabsHQ/xenon-extensions/main/bundle.json
```

To learn how to create your own **addons**, **plugins**, and **bundles**, read **[GUIDE.md](GUIDE.md)**.

---

## TV Remote Controls

| Button | Keyboard | Action |
| :--- | :---: | :--- |
| **Red** | `R` | Hard refresh |
| **Green** | `G` | Toggle cursor |
| **Yellow** | `Y` | Open **Xenon+** overlay inside player (or remove focused Continue Watching item) |
| **Blue** | `B` | Return to launcher / **Xenon+** |
| **Return** | `Esc` | Go back / return to launcher |

> Works with both physical color buttons and Samsung One Remote's on-screen digital color menu.  
> The color-key popup duration is configurable in **Settings → Startup** (`0` to hide).

---

## Compatibility

| Release File | Target Framework | Samsung TV Tizen Version |
| :--- | :---: | :--- |
| `com.projectxenon.tv-1.0.x.tpk` | `net8.0-tizen` (API 10) | **Tizen 10.0+** (2026 TVs & upgraded models) |
| `com.projectxenon.tv-1.0.x-tizen8-9.tpk` | `net6.0-tizen8.0` (API 8) | **Tizen 8.0–9.0** (2024–2025 TVs) |
| `com.projectxenon.tv-1.0.x-tizen5.5-7.tpk` | `tizen60` (API 6, ElmSharp) | **Tizen 5.5–7.0** (2020–2023 TVs — experimental) |

---

## Build & Install

### GitHub Actions (`.tpk`)

Every compile via `.github/workflows/build-tpk.yml` automatically stamps the version to `1.0.<run_number>` in `tizen-manifest.xml`, the .NET assembly version, and the artifact name (`ProjectXenon-tpk-v1.0.<run_number>`), and publishes a **GitHub Release** with a generated changelog.

1. Open the **Actions** tab → **Build Tizen TPK** → **Run workflow** *(only compiles when triggered manually—pushes don't build a new `.tpk`)*.
2. Download the `.tpk` from **Releases** (or the workflow artifact).

### Sideload to a Samsung TV

1. On the TV, open **Apps → App Settings**, enter `1 2 3 4 5` to open **Developer Mode**, turn it **ON**, enter your device's local IP, and reboot the TV.
2. **Recommended:** Use **Apps2Samsung** to push and install the `.tpk` onto your TV over your local network.
3. **Alternative (CLI):** Using Tizen Studio's `sdb`:
   ```bash
   sdb connect <TV_IP_ADDRESS>
   sdb install com.projectxenon.tv-1.0.x.tpk
   ```

---

## Local UI Preview

Preview the launcher, **Xenon+**, **Addons & Plugins**, and **Settings** in any browser without the Tizen SDK:

```bash
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080` and navigate with **Arrow keys**, **Enter**, **Esc**, and **`R` / `G` / `B`**.

> *Native top-level `WebView` navigation, automatic `/tv/` cursor switching, injected clicks inside external sites, and native zoom run inside the compiled `.tpk` on Tizen.*

---

## Credits

- **TMDB** & **AniList** — metadata and artwork in **Xenon+**
- **Font Awesome Free 6.7.2** — bundled icons

---

## License

Licensed under the **MIT License** — see [LICENSE](LICENSE). Copies and derivatives must retain the original copyright and permission notice.
