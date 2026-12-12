# SUBDECK

> Self-contained browser 8-voice groovebox, live loop station, and audio-reactive ASCII holographic scope — zero external audio assets, zero build step.

**Live Demo:** [subdeck-tau.vercel.app](https://subdeck-tau.vercel.app/)  
**Author:** Saad ([github.com/Saaddotcom](https://github.com/Saaddotcom))

---

## What's Inside

- **8-Voice Groovebox & Live Loop Station:** Runs natively in the browser via Web Audio with a detached `BUS` telemetry bar so top-bar controls never shift or resize, paired with a rock-solid 16-step sequencer matrix.
- **Audio-Reactive ASCII / Holographic Scope:** Toggleable 60 FPS character-art display reacting live to audio transients and spectrum levels, switchable between **P1 Matrix Green** and **VT220 Amber Gold**.
- **Five Console Themes:**
  - **Riso Night** — Dual-ink analogue console palette.
  - **Raw Concrete & Signal** — High-contrast industrial utility finish.
  - **Forest Bunker** — Deep olive field console with CRT highlights.
  - **Tokyo Night** — Midnight indigo/violet surfaces with cyan and neon pink accents.
  - **Material You** — Tonal hardware styling with noticeably rounded corners across containers, pads, controls, and pills.
- **16-Bit Stereo `.WAV` Recorder:** Capture and download `.WAV` masters straight from your session.

---

## Run Locally

SUBDECK uses relative paths and requires no build step or bundler. Clone the repository and serve it with any local static server:

```bash
git clone [https://github.com/Saaddotcom/subdeck.git](https://github.com/Saaddotcom/subdeck.git)
cd subdeck
python3 -m http.server 8080
