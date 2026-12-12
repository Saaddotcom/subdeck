# SUBDECK

> Browser-native 8-voice groovebox, live loop station, and audio-reactive ASCII scope — built to be self-contained, fast, and zero-dependency.

**Author:** Saad ([`github.com/Saaddotcom`](https://github.com/Saaddotcom))  
**Live Demo:** *(Add your Vercel URL here once deployed)*

---

## Highlights

- **8-Voice Groovebox & Live Loop Engine:** Pure browser audio synthesis and live looping with zero external audio assets or CDN dependencies.
- **Audio-Reactive ASCII / Holographic Scope:** Toggleable 60 FPS character-art scope synced to audio transients with **P1 Matrix Green** and **VT220 Amber Gold** modes.
- **5 Distinct Console Themes:**
  - **Riso Night** — Dual-ink analogue console aesthetic.
  - **Raw Concrete & Signal** — High-contrast industrial utility look.
  - **Forest Bunker** — Deep olive field console with CRT accents.
  - **Tokyo Night** — Midnight indigo/violet surfaces with cyan and magenta highlights.
  - **Material You** — High-contrast tonal hardware styling with distinctly rounded corners across containers, controls, and pills.
- **Rock-Solid Grid & Detached `BUS` Telemetry:** Detached `BUS` readout strip prevents top-bar layout shifts while keeping the 16-step sequencer matrix locked in place.
- **Master `.WAV` Recording:** Export 16-bit stereo PCM `.WAV` captures directly from the browser.

---

## Run Locally

Since `SUBDECK` uses relative paths and requires no build step, you can serve the project folder using any static server:

```bash
git clone [https://github.com/Saaddotcom/subdeck.git](https://github.com/Saaddotcom/subdeck.git)
cd subdeck
python3 -m http.server 8080
