<div align="center">

# ❄️ Winter Night

**All four seasons, falling on your desktop.**

Snow settles on the bottom of your screen and on top of your windows.
Shake a window and the snow flies off. Roll snowballs and build a snowman.
Spring, summer and autumn bring blossoms, butterflies, dandelion seeds and falling leaves.

[![CI](https://github.com/Veyro-Studios-World/Snow-Falling/actions/workflows/ci.yml/badge.svg)](https://github.com/Veyro-Studios-World/Snow-Falling/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-Fedora%20%7C%20Windows-informational)
![Bun](https://img.shields.io/badge/runtime-Bun-f9f1e1?logo=bun&logoColor=black)
![Electron](https://img.shields.io/badge/Electron-45-47848f?logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)

</div>

---

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Controls](#controls)
- [Building a snowman](#building-a-snowman)
- [Commands](#commands)
- [Packaging](#packaging)
- [How it works](#how-it-works)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Features

| | |
| --- | --- |
| ❄️ **Real-looking snow** | Crisp six-fold crystals, fluffy clumps and distant dots with parallax depth, drifting in a noise-driven wind. Your cursor stirs the flakes. |
| 🏔️ **Snow piles up** | Flakes settle where they land into soft, rounded drifts that level off at a low bank, so your desktop always stays visible. |
| 🪟 **Snow on windows** | Snow settles on top of other apps' windows, follows their rounded corners and moves with them. Shake a window and it flies off in clumps that break apart on the ground. Closing, minimizing or maximizing a window drops all of its snow. |
| ☃️ **Snowman game** | Roll balls that grow from the ground snow, then stack three to build a snowman whose eyes follow your cursor. |
| 🌸 **Four seasons** | Cherry blossoms in spring, dandelion seeds and glowing motes in summer, tumbling leaves in autumn, plus butterflies and grass that changes colour. Your choice is remembered between runs. |
| 🧹 **One-click clear** | A gust of wind sweeps the snow, or the fallen leaves and petals, off the screen. |
| 🪶 **Light on weak machines** | Capped at 60 fps on any refresh rate (60, 75, 144 Hz…). The snowfall thins out automatically when a computer can't keep up. |
| 🖱️ **Never in your way** | Every click goes through to the windows underneath unless you hold Alt or Ctrl. |

> **Supported systems:** Fedora Linux (GNOME, Wayland or X11) and Windows 10/11.

## Getting started

You need [Bun](https://bun.sh) 1.4 or newer.

```bash
git clone https://github.com/Veyro-Studios-World/Snow-Falling.git
cd Snow-Falling
bun install
bun run snow
```

### Fedora (GNOME)

GNOME on Wayland doesn't tell apps where other windows are. To get snow on windows, install the small bundled GNOME Shell extension once:

```bash
bun run snow:gnome
```

Then **log out and back in** (GNOME on Wayland only loads new extensions at login) and enable it:

```bash
gnome-extensions enable qishki-kecha-windows@qishkikecha.uz
```

The extension shares only window rectangles, the cursor position and which modifier keys are held. It sends them over a socket in your private `$XDG_RUNTIME_DIR` that no other user can open. After you update the extension, log out and back in again.

> The overlay runs through XWayland (`--ozone-platform=x11`) because GNOME on Wayland doesn't let regular apps keep a window always on top.

### Windows

Just run `bun run snow`. Window tracking works out of the box (Win32 API through a hidden PowerShell helper).

## Controls

The overlay is click-through: everything you click goes to the windows underneath, except in these cases.

| Input | What it does |
| --- | --- |
| Hold **Alt** | Shows a toolbar at the top: **Winter · Spring · Summer · Autumn · Clear**. Click a button while holding Alt. |
| Hold **Ctrl** (winter) | Lets you play with the snow (see below). Let go of Ctrl and the ball drops. |
| **Ctrl + Alt + P** | Snowman mode: the overlay catches the mouse until you press **Done** or **Esc**. |
| **Ctrl + Alt + C** | Clears the snow. |
| **Ctrl + Alt + H** | Hides or shows the snow. |
| Tray icon | Same menu plus the seasons. Clicking it toggles snowman mode. |

Launching the app again while it's running toggles snowman mode.

## Building a snowman

1. **Roll**: hold Ctrl, press on the snow at the bottom and drag left and right. The ball grows from the snow it picks up and leaves a trench behind.
2. **Lift**: drag a ball upward to pick it up, then drop it on a bigger ball to stack it.
3. **Build**: stack three balls and the snowman comes alive. Coal eyes, a smile, buttons, a carrot nose and twig arms fade in.
4. **Play**: click the snowman to make it hop.
5. **Take apart**: drag the snowman to take its head back.
6. **Smash**: double-click a ball or a snowman to scatter it. A ball thrown hard or dropped from high up shatters into crumbs that sink into the snow.
7. **Clear**: the Clear button (or **C** in snowman mode) sweeps everything away.

## Commands

| Command | What it does |
| --- | --- |
| `bun run snow` | Build and start |
| `bun run snow:play` | Toggle snowman mode |
| `bun run snow:clear` | Clear the snow (does nothing if the app isn't running) |
| `bun run snow:toggle` | Hide / show (starts the app if it isn't running) |
| `bun run snow:stop` | Stop |
| `bun run snow:gnome` | Install the GNOME extension (Fedora) |
| `bun run dev` | Browser version with a night-sky backdrop at <http://localhost:3000> (keys **1–4** switch the season) |
| `bun test` | Run the tests |
| `bun run typecheck` | Type check |

## Packaging

```bash
bun run dist:rpm         # release/winter-night-1.0.0.x86_64.rpm
bun run dist:win         # release/WinterNight-1.0.0-portable.exe   (runs without installing)
bun run dist:win-setup   # release/WinterNight-Setup-1.0.0.exe      (installer; build on Windows or with Wine)
```

- **.rpm**: building it needs `sudo dnf install rpm-build libxcrypt-compat`. Install the result with `sudo dnf install ./release/winter-night-1.0.0.x86_64.rpm`. It also places the GNOME extension in `/usr/share/gnome-shell/extensions`, and each user still enables it once.
- **Portable .exe**: builds on Linux too, but without its icon (setting the icon needs Wine).
- **Code signing**: the .exe isn't signed, so Windows SmartScreen warns on first launch (*More info → Run anyway*). Signing it requires a code-signing certificate.

## How it works

```
┌──────────────────────────── Electron main process ────────────────────────────┐
│  one transparent, click-through, always-on-top overlay per display            │
│  tray, global shortcuts, season setting, single-instance commands             │
│                                                                               │
│  window-watch.ts ── Fedora: GNOME extension over a Unix socket ──┐            │
│                 └── Windows: Win32 helper (EnumWindows + DWM) ───┤            │
│                                window rectangles, cursor, keys   ▼            │
└───────────────────────────────── IPC (preload bridge) ────────────────────────┘
                                          │
┌──────────────────────────── overlay renderer (canvas) ────────────────────────┐
│  snow.ts        flakes, wind, adaptive quality, 60 fps frame pacer            │
│  drift.ts       ground snow: piling, smoothing, digging, clearing             │
│  surfaces.ts    snow on windows: occlusion, shaking, falling clumps           │
│  game/          snowballs and snowmen                                         │
│  seasons/       spring, summer, autumn                                        │
└───────────────────────────────────────────────────────────────────────────────┘
```

The overlay only catches the mouse when it needs to: over the Alt toolbar, or with Ctrl held over a ball or the ground snow. The rest of the time it asks the main process to let every click through.

## Project layout

```
src/
  snow.ts            weather engine: flakes, wind, clearing, season switching
  frame-pacer.ts     60 fps cap that works on any refresh rate
  drift.ts           settled snow layer (ground and window tops)
  surfaces.ts        snow on other apps' windows, shaking and shedding
  snowflake.ts       crystal, clump and dot sprites
  seasons/
    index.ts         spring, summer, autumn: particles, butterflies, grass, fallen leaves
    sprites.ts       petals, blossoms, leaves, dandelion seeds, glowing motes
  game/
    index.ts         snowball and snowman game: input and physics
    draw.ts          balls, snowman, chunks
    fragments.ts     shattered pieces that sink into the snow
    particles.ts     puffs and sparkles
    types.ts         types and physics constants
    math.ts          helpers
  overlay/           desktop overlay page (Electron renderer)
  main.ts, index.html, style.css   browser version
  *.test.ts          unit tests (bun test)
electron/            main process, preload, window tracking
scripts/             build, launcher, GNOME extension installer
assets/              icons and the GNOME extension
build/               .rpm install / remove scripts
```

## Troubleshooting

<details>
<summary><b>No snow on windows (Fedora)</b></summary>

Check that the extension is installed and enabled:

```bash
gnome-extensions info qishki-kecha-windows@qishkikecha.uz
```

If it isn't listed, run `bun run snow:gnome`, log out and back in, then enable it. The app prints a hint in the terminal while it can't reach the extension.
</details>

<details>
<summary><b>The Alt toolbar or Ctrl play doesn't react (Fedora)</b></summary>

An outdated extension doesn't report the modifier keys. Run `bun run snow:gnome` again, then log out and back in.
</details>

<details>
<summary><b>Global shortcuts don't work</b></summary>

Another app may already use them. The terminal says which ones couldn't be registered. Use the tray menu or `bun run snow:play` / `snow:clear` / `snow:toggle` instead.
</details>

<details>
<summary><b>No tray icon on GNOME</b></summary>

GNOME hides tray icons by default. Install the *AppIndicator and KStatusNotifierItem Support* extension, or use the Alt toolbar and the shortcuts.
</details>

## Contributing

Contributions are welcome! Found a bug or have an idea? [Open an issue](https://github.com/Veyro-Studios-World/Snow-Falling/issues). See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and guidelines, and [CHANGELOG.md](CHANGELOG.md) for what has changed.

## License

[MIT](LICENSE) © 2026 [Veyro-Studios](https://github.com/Veyro-Studios-World)

<div align="center">

Made with ❄️ by <a href="https://github.com/Veyro-Studios-World">Veyro-Studios</a>

</div>
