# Xenon

Samsung Smart TV **Tizen .NET (`.tpk`)** app built with **GitHub Actions**.

## Build `.tpk` (GitHub Actions — 0 MB local install)
1. Push this repo to GitHub (branches `main` or `master`).
2. Open the **Actions** tab → **Build Tizen TPK** (runs automatically on push, or click **Run workflow**).
3. Download the **`ProjectXenon-tpk`** artifact.

## Local Preview (UI only)
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080`. Arrow keys, `Enter`, `Esc`, and `R`/`G`/`B` work in the launcher, Xenon+, and Settings.

## Remote Controls on Samsung TV (`.tpk`)
- **Catflix / Atlantic / CueBox:**
  - **Red:** Hard refresh
  - **Green:** Toggle real cursor (auto-ON for CueBox, and auto-ON whenever Catflix/Atlantic leaves `/tv/`)
  - **Blue:** Return to launcher
- **Xenon+:** D-pad / OK, or **Green** for virtual cursor.

## License
MIT + NO CLAUDE License (MITNC-1.0) — see [LICENSE](LICENSE). *(Source-available, not OSI open source.)*
