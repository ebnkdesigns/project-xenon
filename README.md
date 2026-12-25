<div align="center">

<img src="assets/icon.png" alt="Xenon" width="96" />

# Xenon

**A Samsung Smart TV (`Tizen .NET .tpk`) streaming hub built for the remote.**

[![Build Tizen TPK](https://github.com/ebnkdesigns/project-xenon/actions/workflows/build-tpk.yml/badge.svg)](https://github.com/ebnkdesigns/project-xenon/actions/workflows/build-tpk.yml)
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

| Settings | Auto-open Dialog |
| :---: | :---: |
| <img src="docs/screenshots/settings.png" alt="Xenon Settings" width="100%" /> | <img src="docs/screenshots/auto-open-dialog.png" alt="Auto-open on launch dialog" width="100%" /> |

---

## What's Inside

- **Xenon** — Prime Video-inspired dark Material 3 Expressive launcher with a live clock, quick-launch bento grid, and optional startup auto-open.
- **Xenon+** — Aurora teal library powered by **TMDB** (plus optional **AniList** anime tab):
  - Trending, popular, top-rated, genre, and coming-soon carousels
  - Genre filter chips & sort controls (`Popular`, `Top rated`, `Newest`)
  - Live debounced search with `All / Movies / Series` filters
  - Official YouTube trailers, cast row, episode picker, watchlist, and continue watching
  - Multi-player switcher & auto-fallback across **Vidarium**, **Vidy**, and **CineLite**
- **Top-Level Web Portals** — Opens **Catflix** (`/tv`), **Atlantic** (`/tv`), and **CueBox** (`130%` native zoom) directly in a native `Tizen.NUI.BaseComponents.WebView` — no iframes.
- **Native Remote Cursor** — Drawn directly over the `WebView` with D-pad movement, edge auto-scroll, and JavaScript hover/click injection:
  - **CueBox:** Cursor enabled automatically by default
  - **Catflix / Atlantic:** Automatically turns on when navigating outside `/tv/`, and off on `/tv/`
- **Fully Offline Assets** — Bundled **Font Awesome Free 6.7.2** webfonts and custom SVG brand marks.

---

## TV Remote Controls

| Button | Keyboard | Action |
| :--- | :---: | :--- |
| **Red** | `R` | Hard refresh |
| **Green** | `G` | Toggle cursor |
| **Blue** | `B` | Return to launcher |
| **Return** | `Esc` | Disable cursor / go back / return to launcher |

> Works with both physical color buttons and Samsung One Remote's on-screen digital color menu.  
> The color-key popup duration is configurable in **Settings → Startup** (`0` to hide).

---

## Build & Install

### GitHub Actions (`.tpk`)

Every compile via `.github/workflows/build-tpk.yml` automatically stamps the version to `1.0.<run_number>` in `tizen-manifest.xml`, `config.xml`, the .NET assembly version, and the artifact name (`ProjectXenon-tpk-v1.0.<run_number>`).

1. Open the **Actions** tab → **Build Tizen TPK** → **Run workflow** *(only compiles when triggered manually—pushes don't build a new `.tpk`)*.
2. Download the **`ProjectXenon-tpk-v...`** artifact.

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

Preview the launcher, **Xenon+**, and **Settings** in any browser without the Tizen SDK:

```bash
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080` and navigate with **Arrow keys**, **Enter**, **Esc**, and **`R` / `G` / `B`**.

> *Native top-level `WebView` navigation, automatic `/tv/` cursor switching, injected clicks inside external sites, and native `130%` `PageZoomFactor` run inside the compiled `.tpk` on Tizen.*

---

## Credits

- **Catflix** — [catflix.mov/tv](https://catflix.mov/tv)
- **Atlantic** — [atlantic.bz/tv](https://atlantic.bz/tv)
- **CueBox** — [cuebox.tv](https://cuebox.tv/)
- **Vidarium**, **Vidy**, and **CineLite** — embedded players used in **Xenon+**
- **TMDB** & **AniList** — metadata and artwork
- **Font Awesome Free 6.7.2** — bundled icons

---

## License

Licensed under the **MIT License** — see [LICENSE](LICENSE). Copies and derivatives must retain the original copyright and permission notice.
