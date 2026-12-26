# Yuki-chan — Gemini-chan Pixel

A **`640×360`** pixel-art winter theme (**`3×`** exact integer scale on `1080p`) for **Antigravity**, bundled with an optional frosted-glass sidebar, year-round falling snow, and an interactive snowman toy on top of the composer snow ridge.

## Previews

### Noel Cottage + Frosted Glass Sidebar + Snowman (Dark)
![Noel Cottage Live UI](screenshots/preview-winter.png)

### Interactive Snowman & Hand-Packed Snowballs
![Interactive Snowman Preview](screenshots/preview-snowman.png)

### Winter Aurora Preset (Dark)
![Winter Aurora Static Backdrop](screenshots/preview-aurora.png)

### Winter & Noel Presets (Light)
![Winter Light Static Backdrop](screenshots/preview-winter-light.png)
![Noel Light Static Backdrop](screenshots/preview-noel-light.png)
![Winter Home Light Static Backdrop](screenshots/preview-home-light.png)

---

## Features
- **12 native theme presets (`themes/` + `assets/`):** `Gemini Noel` and `Gemini Winter` across `Default`, `Quiet`, and `Static` variants in both `Dark` and `Light` modes.
- **Frosted glass & ambient canvas (`glass/glass.mjs`):**
  - Single GPU-cached frosted-glass sidebar layer (no per-frame blur overhead), plus frosted composer card and user message bubbles.
  - 2-layer parallax falling snow (`96` flakes, no Jan 1 expiration), subtle shooting stars (Dark), and breathing Aurora veil (Winter Dark); auto-pauses when hidden.
  - Automatic daylight contrast tuning for Light modes.
- **Interactive snowman toy (`glass/snowman.js`):**
  - Hold and drag along the top snow ridge to scoop real 1D snow and roll smooth snowballs (falling snow refills scooped dips; rolling stays pinned above the composer ridge and only exits left/right).
  - Keeps at most one loose snowball at a time: roll a second ball and release anywhere over the composer to glide straight onto the body into a complete snowman (capped cleanly at head proportion, returning any excess snow to the ridge; zero stray snowballs).
  - **Click** a snowman for a smooth stationary RGB color cross-fade; **hover** to wave.
  - Drop a snowman or snowball above the composer bar to watch it fall, carve a real snow crater, and push flanking berms outward with zero upward bounce; drag off-edge to watch it crumble slowly into rounded snow clumps, twigs, buttons, carrot, beanie, and scarf.
  - Persists automatically in `localStorage` (`gg_snowman_state_v1`).

## Quick Install (Windows)
1. **Pixel Theme:** Copy this repository folder (named `gemini-pixel-noel`) to:
   ```text
   %USERPROFILE%\.gemini\config\plugins\gemini-pixel-noel
   ```
   Enable **Gemini-chan Pixel** in **Plugins**, then pick a preset in **Settings → Appearance**.
2. **Frosted Glass, Snowfall & Snowman (`glass/` — optional):**
   - `glass\Launch-Antigravity-Glass.cmd` — launch Antigravity with effects hidden (no console window).
   - `glass\Apply-Now.cmd` — hot-reload onto a running CDP-enabled Antigravity window (or after editing `glass\config.json`).
   - `glass\Restart-With-Glass.cmd` — cleanly close Antigravity (including tray) and relaunch with effects.
   - `glass\Remove-Glass.cmd` — remove all effects and restore Antigravity's built-in seasonal snow overlay.

### Auto-Launch by Default (Optional)
Native Antigravity plugins only load static `themes/` and `assets/`. To have frosted glass, snowfall, and the snowman start automatically whenever you open Antigravity:
1. Back up your Start Menu shortcut (`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk`).
2. Point the shortcut (or a separate pinned Desktop shortcut) to:
   - **Target:** `C:\Windows\System32\wscript.exe`
   - **Arguments:** `"%USERPROFILE%\.gemini\config\plugins\gemini-pixel-noel\glass\Launch-Antigravity-Glass.vbs"`
   - **Start in:** `%USERPROFILE%\.gemini\config\plugins\gemini-pixel-noel\glass`
   - **Icon:** `%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe,0`
3. If Antigravity was already open without `--remote-debugging-port=0`, **fully quit** it once (system tray → **Quit/Exit**, or run `glass\Restart-With-Glass.cmd`) before launching again — clicking the **X** button only hides it to the tray, so Electron reuses the old process and ignores the CDP flag.

## Configuration (`glass/config.json`)
| Key | Default | Description |
| --- | --- | --- |
| `snowCount` | `96` | Falling snowflake count (`0–180`) |
| `snowToy` | `true` | Enable/disable scoopable snowbank & snowman toy |
| `ambientCanvas` | `true` | Enable/disable falling snow, shooting stars, and Aurora veil |
| `glassComposer` | `true` | Frosted-glass composer card |
| `glassUserBubble` | `true` | Frosted-glass user message bubbles |
| `targetFps` | `30` | Ambient canvas frame cap (`10–60`) |

> **Switching seasons:** When Google introduces a new seasonal overlay (e.g., Spring after January 1), set `"snowToy": false` and `"ambientCanvas": false` in `glass/config.json` and run `glass\Apply-Now.cmd` to keep the frosted sidebar while yielding cleanly to the built-in seasonal effect.

## License & Attribution
This repository contains non-commercial derivative pixel art (full credits in [CREDITS.md](CREDITS.md)) distributed under **[CC BY-NC-SA 4.0](LICENSE)**:
- Free to share and adapt for **non-commercial** use.
- **Attribution required** (original Gemini-chan design by **ZipZipPipe**, sprites from `yiqiangchen2026/pixel-ai-chan` and `lmy414/ai-chan-sheets`, upstream theme structure from `blycr/antigravity-theme-gemini-chan`).
- Derivative works must be shared under the same **CC BY-NC-SA 4.0** license.
- Additional scripts inside `glass/` (`glass.mjs`, `snowman.js`) are shared under the same non-commercial open terms.
