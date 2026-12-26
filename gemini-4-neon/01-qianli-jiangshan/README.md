# 01 · 《千里江山》 (A Thousand Li of Rivers and Mountains)

- **Model provenance:** Authored by `gemini-4-neon` via the GitHub Copilot remote coding fleet (`crew:gemini`).
- **Requirement:** `liangruibupt/beyond-text-frontier-model-showcase#13` (tracked under `liangruibupt/ai-coding-copilot-pipeline#13`).
- **Integration status:** Root CI (`.github/workflows/ci.yml`) and root `README.md` comparison table integration for `gemini-4-neon/` is **pending**.

## Creative Brief Summary

A self-contained **3-minute (180-second)** real-time 3D blue-green mineral-pigment (*青绿山水*) aerial flight inspired by Northern Song Dynasty landscape painting aesthetics. The experience opens directly via **`file://` double-click** on [`index.html`](index.html) with zero local server or network dependencies, plays a deterministic **D Gong pentatonic** score synthesized in real time via Web Audio, and exports a frame-exact **1920×1080 @ 30fps H.264/AAC MP4** using the same deterministic scene and audio engine offline.

## Quick Start (`file://`, No Server Required)

1. Double-click [`index.html`](index.html) (or open its `file://` URL in any modern WebGL-capable browser).
2. Click **入画启程** (or press `Space`) on the start overlay to unlock Web Audio playback per browser autoplay policy and begin the 3-minute flight.

## Controls

| Control | Input / UI Element | Behaviour |
|---|---|---|
| Start / Autoplay Gesture | **入画启程** button (`#btn-start`) or `Space` | Dismisses the start overlay, unlocks Web Audio `AudioContext`, and starts playback from `0:00`. |
| Play / Pause | Play/Pause button (`#btn-play-pause`) or `Space` | Toggles playback clock and synchronized Web Audio score. If at `3:00`, restarts from `0:00`. |
| Timeline Scrubber | Range slider (`#timeline-scrubber`) | Deterministically seeks scene, camera, atmosphere, epilogue, and audio to any time in `0:00`–`3:00`. |
| Jump to Act 1 (`入山`) | **入山 0:00** button or key `1` | Jumps to `t = 0s` (Morning aged-silk mist). |
| Jump to Act 2 (`神游`) | **神游 0:55** button or key `2` | Jumps to `t = 55s` (Bright mid-day mineral brilliance). |
| Jump to Act 3 (`归隐`) | **归隐 2:15** button or key `3` | Jumps to `t = 135s` (Warm golden-amber dusk). |
| Mute / Unmute | **音效 / 静音中** button (`#btn-mute`) or key `M` | Mutes/unmutes master audio without altering timeline or score position. |
| Volume | Volume slider (`#volume-slider`) | Adjusts master gain (`0.00`–`1.00`, default `0.85`); raising volume above `0` automatically unmutes. |
| Auto-hiding HUD | Pointer move / click / hover on `#stage` or `#cinema-hud` | HUD auto-hides after 3 seconds of active playback and reappears on pointer activity or pause. |
| Replay | **重游画卷** button (`#btn-replay`) | Appears at `3:00` (`ended = true`) on the epilogue overlay to replay from `0:00`. |

## Three Acts Table

Timeline boundaries are defined in [`contracts/timeline.js`](contracts/timeline.js) (`DURATION = 180`, `ACT_1_END = 55`, `ACT_2_END = 135`).

| Act | Name | Time Range | Duration | Atmosphere & Lighting (`scene.js`) | Camera Choreography & Landmarks (`camera.js`) | Musical Arc (`score.js`) |
|---|---|---|---|---|---|---|
| Act 1 | **入山** (Entering the Mountains) | `0:00–0:55` (`0–55s`) | 55s | Morning eastern sun, aged-silk parchment haze, valley mist | Low glide over wide river past arched stone bridge (`14s`) and waterside pavilion (`26s`), rising to reveal layered blue-green peaks (`42s`) | Spacious `guqin` plucks, soft water ambience, gentle build toward `peaks_reveal` (`48s`) |
| Act 2 | **神游** (Soaring Roam) | `0:55–2:15` (`55–135s`) | 80s | High mid-day sun, lower fog density, vivid malachite & azurite mineral brilliance | Soaring sweep into the cloud sea (`58s`), banking past sheer cliffs (`80s`), weaving jagged ridges (`96s`), circling the cloud-piercing spire (`108s`) | Expanded D Gong pentatonic ensemble (`guzheng`, `xiao`, `pad`, `bell`) with accent at `spire_reveal` (`95s`) |
| Act 3 | **归隐** (Secluded Return) | `2:15–3:00` (`135–180s`) | 45s | Low western golden-amber dusk sun, warm glowing cottage lanterns (`lanternGlow` ramp) | Gentle descent into dusk valley (`142s`), approaching lakeside cottage & Mirror Lake (`158s`), settling into still hold (`172s`) with SVG title & vermilion seal (`166–172s` fade) | Serene wind-down (`Act 3 RMS < Act 2 RMS`), accented at `dusk_arrival` (`138s`) and `title_epilogue` (`166s`) |

## `window.__showcase` Debug & Automation API

Defined by [`contracts/showcase.js`](contracts/showcase.js) and implemented in [`main.js`](main.js). **All time values are in seconds within `[0, 180]`.**

| Method | Signature | Description |
|---|---|---|
| `seek` | `window.__showcase.seek(seconds)` | Clamps to `[0, 180]`, deterministically updates scene, camera, audio position, and HUD, renders a frame, and returns state. |
| `getState` | `window.__showcase.getState()` | Returns `{ time, duration: 180, paused, playing, ended, act, actIndex, progress, ready, webglAvailable, error, epilogueOpacity, terrainClearance, camera, score, audio }`. |
| `pause` | `window.__showcase.pause()` | Pauses the playback clock and Web Audio player at the current time. |
| `play` | `window.__showcase.play()` | Resumes playback and starts Web Audio safely (restarts from `0` if at `180`). |
| `replay` | `window.__showcase.replay()` | Resets timeline to `0` and starts playback. |
| `renderFrame` | `window.__showcase.renderFrame(t, { hideHud })` | Offline/verification helper: pauses live playback, optionally force-hides HUD and start overlay, seeks to `t` seconds, and renders synchronously. |
| `resize` | `window.__showcase.resize(width, height)` | Sets WebGL renderer backing size (e.g. `1920, 1080` at `dpr = 1` for frame-exact capture). |
| `setMuted` | `window.__showcase.setMuted(boolean)` | Programmatically mutes/unmutes audio and updates HUD. |
| `setVolume` | `window.__showcase.setVolume(number)` | Programmatically sets master volume in `[0, 1]` and updates HUD. |

## Scene Approach

- **Deterministic Seeded Terrain ([`terrain.js`](terrain.js)):** Pure-JS seeded world (`720 × 720` world units, `DEFAULT_SEED = 0x514c4a53`, `WATER_LEVEL = 0.0`, `CLOUD_SEA_Y = 48.0`) combining domain-warped 2D gradient fBm ochre foothills, ridged fBm overlapping jagged mountain ranges (`峰峦叠错`), three authored sheer rising cliffs (`拔地而起`), a winding river channel opening into the northern Mirror Lake (`明镜湖`), and a solitary cloud-piercing main spire (`孤峰插云`) taller than all surrounding ridges.
- **Custom GLSL Shaders ([`scene.js`](scene.js)):**
  - **Sky Dome (`SKY_VERT` / `SKY_FRAG`):** Aged-silk parchment zenith-to-horizon gradient, subtle woven-silk grain, solar disc with soft ink-wash halo, and horizon haze band.
  - **Mineral-Pigment Terrain (`TERRAIN_VERT` / `TERRAIN_FRAG`):** Elevation- and slope-driven pigment transitions from ochre (`赭石`) riverbanks/foothills to malachite (`石绿`) mid-slopes and azurite (`石青`) peaks/cliffs, layered with painterly axe-cut rock strokes (`斧劈皴`), view-rim and crevice ink contours (`墨线勾勒`), soft wrap illumination, Act 3 cottage lantern glow attenuation, and distance + valley + cloud-sea mist.
  - **Water (`WATER_VERT` / `WATER_FRAG`):** Pure time-driven silk-water ripples with extra calm damping on Mirror Lake, Fresnel sky reflection, and inverted mountain mineral reflection bands.
  - **Cloud Ribbons & Waterfalls (`CLOUD_*`, `WATERFALL_*`):** Animated ink-wash mist ribbons and cascading cliff waterfalls driven strictly by `setTime(t)`.
- **Architectural Motifs & Seeded Props ([`scene.js`](scene.js), [`terrain.js`](terrain.js)):** Arched stone bridge (`虹桥`), waterside pavilion (`临水亭`), lakeside dusk cottage (`水畔草堂`) with glowing lanterns, instanced pine groves (`buildInstancedPines`), river boats (`buildBoatMesh`), soaring cranes (`buildCraneMesh`), and an original inline SVG + CSS epilogue title and vermilion seal (`#epilogue-overlay`) in [`index.html`](index.html).
- **Continuous Aerial Camera Spline ([`camera.js`](camera.js)):** Single continuous 180-second spline with a `C²` speed-weight profile, gentle aerial banking (`|roll| <= 0.28 rad`), smooth settling to a still hold by `177s`, and guaranteed terrain clearance `>= 12` world units across the entire flight.

## Score Approach

- **Shared Deterministic Pentatonic Engine ([`score.js`](score.js), [`contracts/score.js`](contracts/score.js)):** Generates a reproducible 180-second note and cue schedule strictly in the **D Gong pentatonic mode** (`D 宫五声调式`: `D, E, F#, A, B` — `宫, 商, 角, 徵, 羽`), aligned to the three acts and visual reveal cues (`peaks_reveal`, `spire_reveal`, `dusk_arrival`, `title_epilogue`).
- **Shared Synthesis Parameters ([`synth.js`](synth.js)):** Defines `VOICE_PARAMS`, `AMBIENCE_PARAMS`, and `MASTER_PARAMS` for five procedural instruments (`guqin`, `guzheng`, `xiao`, `pad`, `bell`) plus seeded stereo water and wind ambience with soft-knee limiting.
- **Live vs. Offline Parity:**
  - **Live playback ([`audio.js`](audio.js)):** Browser Web Audio API scheduler unlocked on user gesture; supports `play`, `pause`, `seek` (cleanly cancelling prior voices), `mute`, and `volume` without shifting score time.
  - **Offline WAV synthesis ([`synth.js`](synth.js) + [`../tools/render.cjs`](../tools/render.cjs)):** Pure-JS deterministic 48 kHz 16-bit stereo PCM WAV generator (`synth.renderWav`) producing byte-identical output per seed, muxed as 192 kbps AAC with piped 1080p PNG frames via `ffmpeg`.

## Dependencies, Setup & Commands

Run all commands from the group directory [`gemini-4-neon/`](../):

```bash
# Setup
npm ci
npx playwright install --with-deps chromium
# Install ffmpeg/ffprobe: `sudo apt-get install -y ffmpeg` (Debian/Ubuntu) or `brew install ffmpeg` (macOS)

# Verification & Rendering
npm test                            # 45 unit & integration tests (Node.js built-in node:test)
npm run verify:browser              # Playwright file:// verification + 3 act screenshots
npm run render -- --seconds 3       # 3-second 1920x1080 @ 30fps MP4 smoke render
npm run verify:smoke                # 3-second 1080p render + independent ffprobe verification
npm run render                      # Full 180-second 1920x1080 @ 30fps MP4 -> out/qianli-jiangshan-1080p.mp4
```

## Retrieving the Full 180s Video Without Committing It

`gemini-4-neon/out/` (along with `*.mp4`, `*.wav`, `frames/`, and `node_modules/`) is gitignored in [`../.gitignore`](../.gitignore). To produce and retrieve the full 180-second MP4:

1. **Local workstation:** Run `npm run render` inside `gemini-4-neon/`; retrieve `gemini-4-neon/out/qianli-jiangshan-1080p.mp4`.
2. **CI artifact workflow:** Run `npm run render` in a dedicated GitHub Actions job (`timeout-minutes: 120` on CPU, or on a GPU runner) and upload `gemini-4-neon/out/qianli-jiangshan-1080p.mp4` via `actions/upload-artifact`.
3. **Chunked / parallel render:** Because `window.__showcase.renderFrame(t, { hideHud: true })` and `synth.renderWav(...)` are deterministic pure functions of `t`, frame ranges can be rendered in parallel across workers, joined with `ffmpeg -f concat`, and muxed with the single 180s WAV.

## IP & Provenance Statement

- All 3D geometry, terrain math, GLSL shaders, SVG seals, pentatonic composition, audio synthesis, and tooling are **100% original code** authored by `gemini-4-neon`.
- Third-party runtime code is limited to MIT-licensed `three` (`0.187.0`), bundled locally in [`../vendor/three-bundle.js`](../vendor/three-bundle.js) via `esbuild`.
- Wang Ximeng's Northern Song painting *A Thousand Li of Rivers and Mountains* (《千里江山图》, public domain) is used **solely as aesthetic and compositional inspiration**. No scanned painting imagery, copied video footage, copyrighted textures, external web fonts, or third-party music/audio recordings are included or fetched.

## Acceptance Evidence

Detailed scrubbed logs and measured timings are stored in:
- [`../evidence/commands.log`](../evidence/commands.log) — full outputs and exit codes for `npm ci` (`0`), `npm test` (`0`, 45/45 passed), `npm run verify:browser` (`0`), `npm run render -- --seconds 3` (`0`), `npm run verify:smoke` (`0`), and the full-render attempt (`143`).
- [`../evidence/full-render.log`](../evidence/full-render.log) — runner resource profile, full 180s render attempt output, empirical throughput analysis, complete `ffprobe` JSON for the 3s 1080p smoke render, and concrete alternatives.
- Act verification screenshots (from `npm run verify:browser`, hidden HUD):
  - [`../evidence/act1-rushan-t20.jpg`](../evidence/act1-rushan-t20.jpg) (Act 1 `入山`, `t = 20s`, `54,635` bytes)
  - [`../evidence/act2-shenyou-t90.jpg`](../evidence/act2-shenyou-t90.jpg) (Act 2 `神游`, `t = 90s`, `54,109` bytes)
  - [`../evidence/act3-guiyin-t160.jpg`](../evidence/act3-guiyin-t160.jpg) (Act 3 `归隐`, `t = 160s`, `37,648` bytes)

### Honest Report on Full 180s Render Attempt
- On the hosted CPU-only Linux runner (4 vCPU, 15 GiB RAM, no hardware GPU; Chromium SwiftShader software WebGL), `npm run render` synthesized the full 180s 48 kHz stereo WAV and rendered **180 / 5400 frames (3.3%, `t = 5.97s`) in `3:00.02`** before hitting the 180s wall-clock cap (exit code `143`).
- At the measured ~1.0 fps CPU SwiftShader rate (~587 MiB peak RSS), a full 5,400-frame 1080p render takes ~85–90 minutes, exceeding hosted agent command and session timeouts. Resolution (`1920×1080`), frame rate (`30fps`), and length (`180s`) were **not** reduced.
- The identical 1920×1080 @ 30fps H.264 (`yuv420p`) + AAC (`48kHz stereo`) pipeline was verified end-to-end and probed with `ffprobe` via the 3-second smoke render (`EXIT_CODE=0`, `1,370,061` bytes, `90` video frames, `3.000000s` duration).

### Explicit Labels: Manual Visual Judgement & Untested Performance
- **Manual visual judgement:** Automated tests assert non-blank frames, luminance/color diversity, inter-act pixel differences, camera clearance `>= 12`, and audio peak/RMS invariants. Subjective artistic evaluation (mineral brushwork fidelity, composition beauty, musical expressiveness, audio-visual emotional sync) requires human viewing and listening.
- **Untested performance:** Real-time interactive frame rate (e.g., 60fps smoothness on consumer desktop/laptop GPUs or mobile devices) and full 180s hardware-accelerated render speed were **not tested** in this headless CPU-only environment.
