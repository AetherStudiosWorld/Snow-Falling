# 🤝 Contributing

Thanks for helping make it snow! ❄️

## 🚀 Setup

```bash
bun install
bun run dev        # browser version with hot reload: http://localhost:3000
bun run snow       # desktop overlay (builds first)
```

The browser version is the quickest way to work on the snow, the seasons and the snowman game. Use the desktop overlay for anything involving windows, the toolbar or the tray.

## ✅ Before you open a pull request

```bash
bun run typecheck
bun test
bun run build
```

All three should pass.

## 📐 Guidelines

- **Bun, not Node tooling.** Use `bun test`, `bun build` and `Bun.$`. No webpack, vite or jest.
- **Keep the overlay out of the way.** It must stay click-through unless the user holds Alt or Ctrl, or is in snowman mode.
- **Keep it light.** Everything runs at up to 60 fps on top of the whole desktop. Avoid allocations in per-frame code, and pre-render sprites instead of drawing complex shapes every frame.
- **Both platforms.** Changes to `electron/` should work on Fedora (GNOME, XWayland) and Windows. If you can only test one of them, say so in the pull request.
- **Tests for logic.** Pure logic (drifts, surfaces, timing) gets a `*.test.ts` next to the file.
- **Comments explain why**, not what the next line does.

## 🐛 Reporting bugs

Please include:

- your OS and version (e.g. Fedora 43 GNOME 49 Wayland, Windows 11 24H2),
- display setup (number of monitors, scaling, refresh rate),
- what you did, what you expected and what happened,
- the terminal output of `bun run snow`.
