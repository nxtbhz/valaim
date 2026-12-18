<p align="center">
  <img src="app/build/icon.png" alt="valaim logo" width="128">
</p>

<h1 align="center">valaim</h1>

<p align="center">
  Personal, performance-focused fork of <a href="https://github.com/unkwsr/open-aim"><b>openVaim</b></a>.<br>
  Warm up on the maps you actually queue — maintained independently for custom optimizations and personal workflow needs.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-44cc11" alt="MIT license"></a>
  <a href="https://github.com/unkwsr/open-aim"><img src="https://img.shields.io/badge/upstream-unkwsr%2Fopen--aim-24292f?logo=github" alt="Upstream openVaim"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011%20%7C%20Linux%20(source)-0078d4" alt="Platforms">
</p>

> [!NOTE]
> **About this fork & Credits**
>
> **valaim** is an independent personal fork of **[openVaim (`unkwsr/open-aim`)](https://github.com/unkwsr/open-aim)** created and maintained separately by [@nxtbhz](https://github.com/nxtbhz) to experiment with performance optimizations, lower input/frame latency, and tailored personal adjustments.
>
> **All credit for the original project goes to [unkwsr](https://github.com/unkwsr) and the [openVaim contributors](https://github.com/unkwsr/open-aim/graphs/contributors)**, as well as the upstream inspirations ([AimPro](https://aimpro.world) and the [ishoutu aim trainer](https://ishoutu.cn/aim)).
>
> Looking for the official releases, installer, or community? Please visit and support the original project:
> **[openVaim on GitHub](https://github.com/unkwsr/open-aim)** • **[Official Releases](https://github.com/unkwsr/open-aim/releases)** • **[Discord](https://discord.gg/W2RWG392Rm)** • **[Ko-fi](https://ko-fi.com/openvaim)**

<details>
<summary><b>Read in other languages</b></summary>
<p align="center">
  <b>English</b> | <a href="docs/readme/README.pt-BR.md">Português</a> | <a href="docs/readme/README.zh-CN.md">简体中文</a> | <a href="docs/readme/README.ja.md">日本語</a> | <a href="docs/readme/README.ko.md">한국어</a> | <a href="docs/readme/README.tr.md">Türkçe</a> | <a href="docs/readme/README.es.md">Español</a>
</p>
</details>

<p align="center">
  <img src="docs/images/v1.5/hero-pearl.webp" alt="Round on Pearl" width="100%">
</p>

## Contents

- [What's different in this fork](#whats-different-in-this-fork)
- [Features (from openVaim)](#features-from-openvaim)
- [Run from source](#run-from-source)
- [Tests](#tests)
- [Credits & License](#credits--license)

## What's different in this fork

This fork tracks personal engineering improvements on top of `openVaim 1.5.1` (upstream commit `49918a9`):

- **Async local HTTP asset server & caching (`app/static-assets.cjs`, `app/main.js`, `app/studio-store.js`)**
  - Replaced blocking per-request file reads with an asynchronous static asset server featuring in-memory LRU caching, `ETag` / `304 Not Modified` validation, and streamed responses for large assets (>4 MB).
  - Cached Studio drill/recording lookups with automatic invalidation on IPC write paths instead of scanning the filesystem on every HTTP request.
- **Lower-overhead worker input & audio/HUD feedback (`app/site/local/worker-ability-feedback.mjs`, `threaded-game-bridge.mjs`, `worker-game-entry.mjs`)**
  - Batched worker mouse input delivery while preserving signed movement deltas, press-boundary splitting across ring wraparound, and Smooth Aim timing.
  - Switched worker ability and weapon audio notifications to edge/event-driven updates instead of sending redundant payloads every 128 Hz tick.
- **Reduced DOM churn & bounded hitbox history (`app/angle-aids.js`, `app/site/local/presented-hitboxes.mjs`, `app/sniper-scopes.js`)**
  - Replaced high-frequency DOM mutations in pre-aim angle aids with a single lightweight `<canvas>` overlay.
  - Deferred presented-hitbox pose resolution until requested and bounded frame history by count and age.
- **Regression test scripts (`scripts/test-local-http.cjs`, `scripts/test-presented-hitboxes.mjs`, `scripts/test-worker-feedback.mjs`)**
  - Added focused Node test suites covering static asset caching/streaming, Studio cache invalidation, presented hitboxes, mouse batching, and ability/weapon audio edges.

## Features (from openVaim)

Everything from upstream **openVaim 1.5** is preserved:

- **Scenarios:** 87+ scenarios across 12 maps (Abyss, Ascent, Bind, Corrode, Fracture, Haven, Icebox, Lotus, Pearl, Split, Summit, Sunset) covering pre-aim, holds/retakes, anti-flash, tracking, Aim Rush, and Target Workshop, with bots from Iron to Radiant.
- **Lobby & Playlists:** Pick maps, preview bot spawns, configure round rules, and chain warmups with shareable `PL-` playlist codes.
- **Creator & Workshop:** Build custom scenarios with custom bot paths, Copycat movement recording, cover geometry, and offline scenario support.
- **Agents, Skins & Settings:** Play with Jett, Neon, Chamber, Reyna, Iso, and Raze kits; import VALORANT sensitivity, ADS/scope multipliers, crosshair, and keybinds; inspect post-round accuracy graphs and replays.

## Run from source

Requires [Node.js](https://nodejs.org) 20+. The game files in `base/` and `app/site/` are already included in this repository (see [docs/game-files.md](docs/game-files.md)).

```bash
git clone https://github.com/nxtbhz/valaim.git
cd valaim/app
npm install
npm start
```

To build a Windows installer/portable package:

```bash
cd app
npm run build
```

Port `8000` already in use? Launch with `--port=8001`.
For architecture and scenario format details, see [docs/architecture.md](docs/architecture.md) and [docs/scenario-format.md](docs/scenario-format.md).

## Tests

From the repository root:

```bash
node scripts/build-scenarios.mjs --check
node scripts/test-local-http.cjs
node scripts/test-presented-hitboxes.mjs
node scripts/test-worker-feedback.mjs
```

## Credits & License

- **Original project:** [openVaim (`unkwsr/open-aim`)](https://github.com/unkwsr/open-aim) — Copyright (c) 2026 [unkwsr](https://github.com/unkwsr) and contributors.
- **Inspirations & upstream credits:** [AimPro](https://aimpro.world) and the [ishoutu aim trainer](https://ishoutu.cn/aim).
- **Support the original creators:** [openVaim on Ko-fi](https://ko-fi.com/openvaim) • [openVaim Discord](https://discord.gg/W2RWG392Rm).
- **License:** [MIT License](LICENSE) (covers the code and scenarios in this repository; does not cover the game files described in [docs/game-files.md](docs/game-files.md)).

---

<sub>
Not affiliated with, endorsed, or sponsored by Riot Games. VALORANT and all related names, maps, and art belong to Riot Games. Built with <a href="https://www.electronjs.org">Electron</a> and <a href="https://threejs.org">three.js</a>.
</sub>
