# Xenon

A Samsung Smart TV (**Tizen .NET `.tpk`**) streaming hub that brings a custom cinema library (**Xenon+**) and web portals together in one remote-friendly app.

## Features

- **Launcher** — Clean Material 3 Expressive dark layout with a quick-launch bento grid, live clock, and configurable startup auto-open.
- **Xenon+** — Browse trending/popular movies and series via TMDB (with optional AniList anime tab), genre & sort filters, live search, YouTube trailer previews, episode picker, cast row, watchlist, and continue watching. Multi-player switching and auto-fallback across **Vidarium**, **Vidy**, and **CineLite**.
- **Top-level WebView Portals** — Opens **Catflix** (`/tv`), **Atlantic** (`/tv`), and **CueBox** (130% native zoom) directly in a native `Tizen.NUI.BaseComponents.WebView` (no iframes).
- **Native Remote Cursor** — Real cursor overlay rendered above the `WebView` with D-pad movement, edge auto-scroll, and JavaScript click/hover injection:
  - **CueBox:** Cursor enabled by default.
  - **Catflix / Atlantic:** Automatically turns on when navigating outside `/tv/`, and off on `/tv/`.
- **Settings** — TMDB API key/token, optional AniList toggle, auto-open popup dialog, player order & timeout, configurable color-key popup duration, and library reset controls.
- **Offline Assets** — Bundled Font Awesome Free 6.7.2 webfonts and SVG brand marks.

## TV Remote Shortcuts

| Button | Action |
| :--- | :--- |
| **Red** (`R`) | Hard refresh |
| **Green** (`G`) | Toggle cursor |
| **Blue** (`B`) | Return to launcher |
| **Return / Esc** | Disable cursor / go back / return to launcher |

*(Color-button shortcuts work with both physical color buttons and Samsung One Remote's on-screen digital color menu.)*

## Building the `.tpk`

Builds run automatically via **GitHub Actions** (`.github/workflows/build-tpk.yml`):

1. Push to `main` (or trigger **Build Tizen TPK** manually from the **Actions** tab).
2. Download the **`ProjectXenon-tpk`** artifact from the finished workflow run.

### Sideloading to a Samsung TV
1. Enable **Developer Mode** on the TV (`Apps → App Settings → 12345`), turn it **ON**, enter your PC's local IP, and reboot the TV.
2. Connect and install using Tizen Studio's `sdb`:
   ```bash
   sdb connect <TV_IP_ADDRESS>
   sdb install ProjectXenon.tpk
   ```

## Local UI Preview

You can preview the web UI (`index.html`, Launcher, Xenon+, Settings) in any desktop browser:

```bash
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080` and navigate with **Arrow keys**, **Enter**, **Esc**, and **`R` / `G` / `B`**.

> Note: Native top-level `WebView` navigation, automatic `/tv/` cursor switching, injected cursor clicks inside external sites, and native `130%` `PageZoomFactor` only run inside the compiled `.tpk` on Tizen.

## License

Licensed under a modified **MIT + NO CLAUDE License (MITNC-1.0)** based on [`the-shop/mitnc` v1.1](https://github.com/the-shop/mitnc/tree/v1.1/versions/MITNC-1.0), extended to also exclude **OpenAI / ChatGPT** — see [LICENSE](LICENSE).

*(Source-available license, not an OSI-approved open-source license.)*
