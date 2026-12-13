// Runs inside the transparent desktop overlay (Electron renderer).
import { startSnow } from "../snow.ts";
import type { AppWindow } from "../surfaces.ts";
import { isIntensity, isSeason, SEASONS, type Intensity, type Season } from "../weather.ts";

interface Pointer {
  x: number;
  y: number;
  ctrl: boolean;
  alt: boolean;
}

interface SnowBridge {
  onPointer(cb: (p: Pointer | null) => void): void;
  onSeason(cb: (season: string) => void): void;
  setSeason(season: string): void;
  onIntensity(cb: (intensity: string) => void): void;
  setIntensity(intensity: string): void;
  onToggle(cb: (visible: boolean) => void): void;
  onPlay(cb: (play: boolean) => void): void;
  onWindows(cb: (windows: AppWindow[]) => void): void;
  onClear(cb: () => void): void;
  setCapture(capture: boolean): void;
  exitPlay(): void;
}

declare global {
  interface Window {
    snowBridge?: SnowBridge;
  }
}

const snow = startSnow(document.getElementById("snow") as HTMLCanvasElement, {
  // heavy snowfall: about 520 flakes on a 1920×1080 screen
  areaPerFlake: 4000,
  maxFlakes: 900,
  maxRadius: 10,
  // the ground snow levels off at a low bank so the desktop always stays visible;
  // hold Alt and press Clear to sweep it away
  maxDrift: 140,
  accumulation: 0.25,
  opacity: 1,
});

window.addEventListener("resize", () => snow.resize());

let playing = false;
let capturing = false;

const toolbar = document.getElementById("toolbar")!;
let ctrlHeld = false;
let altHeld = false;

/** Is (x, y) over the toolbar (with a little slack)? */
function overToolbar(x: number, y: number) {
  const r = toolbar.getBoundingClientRect();
  return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6;
}

/**
 * The overlay never gets in the way: it catches the mouse only while
 *  - Alt is held and the cursor is over the toolbar (seasons, Clear), or
 *  - Ctrl is held over snow you can play with (winter).
 * Letting go of Ctrl drops the ball; every click goes to the windows underneath again.
 */
function updateCapture(p: Pointer | null) {
  const ctrl = !!p?.ctrl;
  const alt = !!p?.alt;
  if (ctrl !== ctrlHeld) {
    ctrlHeld = ctrl;
    document.body.classList.toggle("ctrl", ctrl);
  }
  if (alt !== altHeld) {
    altHeld = alt;
    document.body.classList.toggle("alt", alt);
  }
  if (!ctrl && snow.dragging) snow.release();
  const want =
    !!p && ((alt && overToolbar(p.x, p.y)) || (ctrl && !alt && (snow.dragging || snow.wantsPointer(p.x, p.y))));
  if (want === capturing) return;
  capturing = want;
  window.snowBridge?.setCapture(want);
  if (!want) document.body.style.cursor = "default";
}

// Normally the overlay is click-through, so Electron reports the cursor position.
// In snowman mode real pointer events arrive instead.
window.snowBridge?.onPointer((p) => {
  if (playing) return;
  updateCapture(p);
  if (capturing) return; // real pointer events arrive while capturing
  if (p) snow.setPointer(p.x, p.y);
  else snow.clearPointer();
});
window.snowBridge?.onToggle((visible) => (visible ? snow.resume() : snow.pause()));
window.snowBridge?.onPlay((play) => {
  playing = play;
  capturing = false;
  document.body.classList.toggle("play", play);
  if (!play) document.body.style.cursor = "default";
});

window.snowBridge?.onClear(() => snow.clear());
window.snowBridge?.onWindows((list) => snow.setWindows(list));

// ---------- Seasons ----------
function showSeason(s: Season) {
  snow.setSeason(s);
  for (const name of SEASONS) document.body.classList.toggle(name, name === s);
  for (const b of toolbar.querySelectorAll<HTMLButtonElement>("[data-season]")) {
    b.classList.toggle("active", b.dataset.season === s);
  }
}
showSeason("winter");
window.snowBridge?.onSeason((s) => {
  if (isSeason(s)) showSeason(s);
});

// ---------- Snowfall strength ----------
function showIntensity(i: Intensity) {
  snow.setIntensity(i);
  for (const b of toolbar.querySelectorAll<HTMLButtonElement>("[data-intensity]")) {
    b.classList.toggle("active", b.dataset.intensity === i);
  }
}
showIntensity("normal");
window.snowBridge?.onIntensity((i) => {
  if (isIntensity(i)) showIntensity(i);
});

toolbar.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  const button = (e.target as HTMLElement).closest("button");
  if (!button) return;
  if (button.id === "toolbar-clear") snow.clear();
  else if (isIntensity(button.dataset.intensity)) {
    if (window.snowBridge) window.snowBridge.setIntensity(button.dataset.intensity);
    else showIntensity(button.dataset.intensity);
  } else if (isSeason(button.dataset.season)) {
    // the main process tells every overlay (one per display) and remembers the choice
    if (window.snowBridge) window.snowBridge.setSeason(button.dataset.season);
    else showSeason(button.dataset.season);
  }
});
document.getElementById("clear")!.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  snow.clear();
});
document.getElementById("exit")!.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  window.snowBridge?.exitPlay();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && playing) window.snowBridge?.exitPlay();
});
