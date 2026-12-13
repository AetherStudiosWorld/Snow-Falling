# 📝 Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0] - 2026-12-13

### Added

- **Snowfall strength**: Light, Normal and Blizzard, from the Alt toolbar or the tray, remembered between runs. A blizzard brings more than twice the flakes and a strong wind that builds up gradually.
- **Pause in full screen**: the snow stops on a display while a fullscreen video, game or presentation is in front there. On by default; switch it off in the tray. On Fedora, run `bun run snow:gnome` and log out and back in once, since the GNOME extension now reports fullscreen windows.
- The browser version has a backdrop for every season, twinkling stars, shooting stars and a control bar, and remembers your choices.

### Fixed

- Hiding and showing the snow in quick succession no longer starts a second animation loop.
- The overlay no longer keeps drawing when it's created while the snow is hidden (for example, when a monitor is plugged in).

## [1.0.0] - 2026-12-11

First public release: snow that settles on the screen and on your windows, the snowman game, and spring, summer and autumn, for Fedora (GNOME) and Windows.

### Fixed

- **Snow no longer buries the desktop.** The ground snow used to keep rising to 92% of the screen height (in about an hour). It now levels off at a 140 px bank.
- **60 fps on any refresh rate.** On 75, 90, 144 and 165 Hz screens the frame cap used to drop to 37–55 fps, and on 75 Hz the adaptive quality wrongly decided the computer was too slow. A new frame pacer keeps frames on a fixed 60 fps grid.
- Snowballs can no longer be made outside winter in the browser version.
- Flakes still in the air when winter ends no longer pile up out of sight and reappear the next winter. The invisible fine snow now only falls in winter.
- Snow on windows no longer stays in old places after hiding and showing the overlay.
- Window positions are now correct on Windows with several monitors at different scaling (per-monitor DPI awareness).
- The cursor stirs the snow in snowman mode and while Ctrl is held.
- `snow:clear` with nothing running no longer starts the app, and `snow:toggle` with nothing running starts it visible instead of hidden.
- Commands sent to a running instance are read from the forwarded data, not from argv, which Chromium may rewrite.
- Taking apart a snowman twice can no longer remove a different snowman.
- In the browser version, the cursor's wind now stops when the pointer leaves the page.

### Changed

- An idle cursor no longer sends pointer updates to the overlay 30 times a second.
- The GNOME extension's UUID is read from `metadata.json` instead of being repeated in scripts.
- The build launcher runs the same Bun binary instead of looking up `bun` on the PATH.
- `@types/bun` is pinned to an exact version.

### Added

- Unit tests for the frame pacer, the drift layer and snow on windows (`bun test`).
- MIT license, contributing guide and this changelog.
- GitHub Actions CI (type check, tests, build), issue forms and a pull request template.

[1.1.0]: https://github.com/Khakimov-Studios/Snow-Falling/releases/tag/v1.1.0
[1.0.0]: https://github.com/Khakimov-Studios/Snow-Falling/releases/tag/v1.0.0
