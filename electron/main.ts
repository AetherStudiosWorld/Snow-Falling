// Transparent, click-through overlay windows that let it snow on the desktop.
// Supported systems: Fedora Linux (GNOME, X11/XWayland) and Windows.
import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray,
  type Display,
} from "electron";
import fs from "node:fs";
import path from "node:path";
import { watchWindows, type ScreenWindow } from "./window-watch.ts";

const IS_LINUX = process.platform === "linux";
const IS_WINDOWS = process.platform === "win32";

const OVERLAY_HTML = path.join(import.meta.dirname, "../overlay/overlay.html");
const PRELOAD = path.join(import.meta.dirname, "preload.cjs");
const TRAY_ICON = path.join(import.meta.dirname, "../../assets/tray.png");
const APP_ICON = path.join(import.meta.dirname, "../../assets/icon.png");

if (!IS_LINUX && !IS_WINDOWS) {
  console.error("Winter Night only supports Fedora Linux and Windows.");
  app.exit(1);
}

if (IS_LINUX) {
  // required for a transparent window
  app.commandLine.appendSwitch("enable-transparent-visuals");
  // On GNOME Wayland an always-on-top window only works through XWayland
  // (the launcher passes --ozone-platform=x11; this is the fallback)
  if (!app.commandLine.hasSwitch("ozone-platform")) app.commandLine.appendSwitch("ozone-platform", "x11");
}
if (IS_WINDOWS) app.setAppUserModelId("WinterNight.Snow");

// Single instance: launching again forwards the command to the running one
// (--toggle hide/show, --play snowman mode, --clear clear the snow, --quit stop).
// The flags travel as additionalData: Chromium may reorder or drop unknown switches in argv.
type Command = "quit" | "toggle" | "clear" | "play" | null;

function commandOf(argv: readonly string[]): Command {
  for (const c of ["quit", "toggle", "clear", "play"] as const) if (argv.includes(`--${c}`)) return c;
  return null;
}

const isPrimary = app.requestSingleInstanceLock({ argv: process.argv });
const cmd = commandOf(process.argv);
/** --quit or --clear with nothing running: there's nothing to do */
const nothingToDo = cmd === "quit" || cmd === "clear";

if (!isPrimary || nothingToDo) {
  if (isPrimary) console.log("Winter Night isn't running.");
  app.quit();
}

// ---------- Settings (the chosen season survives restarts) ----------
type Season = "winter" | "spring" | "summer" | "autumn";
const SEASONS: { id: Season; label: string }[] = [
  { id: "winter", label: "❄  Winter" },
  { id: "spring", label: "🌸  Spring" },
  { id: "summer", label: "☀  Summer" },
  { id: "autumn", label: "🍂  Autumn" },
];
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");

function loadSeason(): Season {
  try {
    const s = JSON.parse(fs.readFileSync(settingsFile(), "utf8")).season;
    if (SEASONS.some((x) => x.id === s)) return s;
  } catch {
    // first run
  }
  return "winter";
}

/** Overlay per display id */
const overlays = new Map<number, BrowserWindow>();
/** The pointer message each overlay was last sent, so an idle cursor costs no IPC */
const lastPointer = new WeakMap<BrowserWindow, string>();
let visible = true;
let playing = false;
let tray: Tray | null = null;
let season: Season = "winter";

/**
 * Snow covers the work area: on Windows it piles up on top of the taskbar,
 * on GNOME it starts below the top bar.
 */
const areaOf = (d: Display) => d.workArea;

function createOverlay(display: Display) {
  const win = new BrowserWindow({
    ...areaOf(display),
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    icon: APP_ICON,
    webPreferences: {
      preload: PRELOAD,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // clicks go through to the windows underneath
  win.setIgnoreMouseEvents(true);
  win.loadFile(OVERLAY_HTML);
  win.once("ready-to-show", () => {
    win.setBounds(areaOf(display));
    if (visible) win.showInactive();
    if (playing) applyPlay(win);
    win.webContents.send("snow:season", season);
    sendWindows(win);
  });
  win.on("closed", () => overlays.delete(display.id));
  overlays.set(display.id, win);
}

function syncDisplays() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map((d) => d.id));
  for (const [id, win] of overlays) {
    if (!ids.has(id)) win.destroy();
  }
  for (const d of displays) {
    const existing = overlays.get(d.id);
    if (existing) existing.setBounds(areaOf(d));
    else createOverlay(d);
  }
}

function setVisible(v: boolean) {
  visible = v;
  if (!v && playing) setPlaying(false);
  for (const win of overlays.values()) {
    win.webContents.send("snow:toggle", v);
    if (v) {
      win.showInactive();
      // updates are dropped while hidden: catch up so the snow isn't left in old places
      sendWindows(win);
      lastPointer.delete(win);
    } else win.hide();
  }
  updateTray();
}

/** Snowman mode: the overlay captures the mouse (windows underneath can't be clicked meanwhile) */
function applyPlay(win: BrowserWindow) {
  win.setIgnoreMouseEvents(!playing);
  win.setFocusable(playing);
  win.webContents.send("snow:play", playing);
  // the renderer ignores pointer updates in snowman mode: resend the current one afterwards
  lastPointer.delete(win);
  if (playing) {
    win.showInactive();
    win.focus();
  }
}

function setPlaying(v: boolean) {
  if (v && season !== "winter") return; // there's no snow to play with
  playing = v;
  if (v && !visible) setVisible(true);
  for (const win of overlays.values()) applyPlay(win);
  updateTray();
}

function setSeason(s: Season) {
  season = s;
  // snowman mode only makes sense in winter
  if (s !== "winter" && playing) setPlaying(false);
  for (const win of overlays.values()) win.webContents.send("snow:season", s);
  updateTray();
  try {
    fs.writeFileSync(settingsFile(), JSON.stringify({ season: s }));
  } catch {
    // not fatal: the season just won't be remembered
  }
}

ipcMain.on("snow:set-season", (_e, s: Season) => {
  if (SEASONS.some((x) => x.id === s)) setSeason(s);
});

function clearSnow() {
  for (const win of overlays.values()) win.webContents.send("snow:clear");
}

ipcMain.on("snow:exit-play", () => setPlaying(false));

// Outside snowman mode the overlay catches the mouse only over snow it can play with
ipcMain.on("snow:capture", (e, capture: boolean) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win && !playing) win.setIgnoreMouseEvents(!capture);
});

// ---------- Other apps' windows (snow lands on them) ----------
let screenWindows: ScreenWindow[] = [];

function sendWindows(win: BrowserWindow) {
  const b = win.getBounds();
  const local = screenWindows
    .filter((w) => w.x < b.x + b.width && w.x + w.w > b.x && w.y < b.y + b.height && w.y + w.h > b.y)
    .map((w) => ({ ...w, x: w.x - b.x, y: w.y - b.y }));
  win.webContents.send("snow:windows", local);
}

function updateWindows(list: ScreenWindow[]) {
  screenWindows = list;
  if (!visible) return;
  for (const win of overlays.values()) sendWindows(win);
}

/** Cursor reported by the GNOME extension (XWayland only sees it over X11 windows) */
let shellPointer: { x: number; y: number } | null = null;
/** Ctrl held: play with the snow. Alt held: the toolbar. Otherwise every click passes through. */
let ctrlHeld = false;
let altHeld = false;

// The overlays are click-through, so the cursor is tracked here
const POINTER_POLL_MS = 33;

function trackPointer() {
  setInterval(() => {
    if (!visible) return;
    const p = shellPointer ?? screen.getCursorScreenPoint();
    const displays = screen.getAllDisplays();
    for (const [id, win] of overlays) {
      const d = displays.find((dd) => dd.id === id);
      if (!d) continue;
      const a = areaOf(d);
      const inside = p.x >= a.x && p.y >= a.y && p.x < a.x + a.width && p.y < a.y + a.height;
      const msg = inside ? { x: p.x - a.x, y: p.y - a.y, ctrl: ctrlHeld, alt: altHeld } : null;
      const key = JSON.stringify(msg);
      if (lastPointer.get(win) === key) continue;
      lastPointer.set(win, key);
      win.webContents.send("snow:pointer", msg);
    }
  }, POINTER_POLL_MS);
}

// ---------- Tray (always on Windows; on GNOME with the AppIndicator extension) ----------
function updateTray() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Season",
        submenu: SEASONS.map((s) => ({ label: s.label, type: "radio" as const, checked: season === s.id, click: () => setSeason(s.id) })),
      },
      { label: "☃  Snowman mode", type: "checkbox", checked: playing, enabled: season === "winter", click: () => setPlaying(!playing) },
      { label: "🧹  Clear snow", click: clearSnow },
      { label: visible ? "Hide snow" : "Show snow", click: () => setVisible(!visible) },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
}

function createTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(TRAY_ICON));
    tray.setToolTip("Winter Night");
    // clicking the icon toggles snowman mode
    tray.on("click", () => setPlaying(!playing));
    updateTray();
  } catch {
    tray = null;
  }
}

// ---------- Global shortcuts ----------
const SHORTCUTS: [string, () => void][] = [
  ["Control+Alt+P", () => setPlaying(!playing)],
  ["Control+Alt+C", clearSnow],
  ["Control+Alt+H", () => setVisible(!visible)],
];

function registerShortcuts() {
  const failed = SHORTCUTS.filter(([key, fn]) => {
    try {
      return !globalShortcut.register(key, fn);
    } catch {
      return true;
    }
  }).map(([key]) => key);
  if (failed.length) console.log(`Shortcuts unavailable (${failed.join(", ")}) — use bun run snow:play / snow:clear instead`);
}

if (isPrimary && !nothingToDo) {
  app.on("second-instance", (_e, argv, _cwd, data) => {
    const forwarded = (data as { argv?: unknown } | null)?.argv;
    const command = commandOf(Array.isArray(forwarded) ? forwarded : argv);
    if (command === "quit") app.quit();
    else if (command === "toggle") setVisible(!visible);
    else if (command === "clear") clearSnow();
    // --play, or the app's launcher clicked again: toggle snowman mode
    else setPlaying(!playing);
  });

  app.whenReady().then(() => {
    season = loadSeason();
    syncDisplays();
    screen.on("display-added", syncDisplays);
    screen.on("display-removed", syncDisplays);
    screen.on("display-metrics-changed", syncDisplays);
    trackPointer();
    const stopWatching = watchWindows(updateWindows, (input) => {
      if (input.pointer) shellPointer = input.pointer;
      ctrlHeld = input.ctrl;
      altHeld = input.alt;
    });
    createTray();
    registerShortcuts();
    if (cmd === "play") setPlaying(true);
    app.on("will-quit", () => {
      stopWatching();
      globalShortcut.unregisterAll();
    });
    console.log(`${SEASONS.find((s) => s.id === season)!.label.split(" ")[0]}  Winter Night is running (${season}). Hold Alt for seasons and Clear. Stop with: bun run snow:stop`);
  });

  // overlays are recreated when displays change — keep running
  app.on("window-all-closed", () => {});

  process.on("SIGINT", () => app.quit());
  process.on("SIGTERM", () => app.quit());
}
