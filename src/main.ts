// Browser version: the snow over a seasonal backdrop, with a control bar.
import { createSky } from "./sky.ts";
import { startSnow } from "./snow.ts";
import { INTENSITIES, isIntensity, isSeason, SEASONS, type Intensity, type Season } from "./weather.ts";

/** localStorage can be blocked; the page works without it */
function recall(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // just not remembered
  }
}

const savedSeason = recall("season");
const savedIntensity = recall("intensity");
let season: Season = isSeason(savedSeason) ? savedSeason : "winter";
let intensity: Intensity = isIntensity(savedIntensity) ? savedIntensity : "normal";

const snow = startSnow(document.getElementById("snow") as HTMLCanvasElement);
const sky = createSky(document.getElementById("backdrop")!, season);
const controls = document.getElementById("controls")!;

function refresh() {
  document.body.dataset.season = season;
  for (const b of controls.querySelectorAll<HTMLButtonElement>("button")) {
    if (b.dataset.season) b.ariaPressed = String(b.dataset.season === season);
    if (b.dataset.intensity) b.ariaPressed = String(b.dataset.intensity === intensity);
  }
}

function setSeason(next: Season) {
  season = next;
  snow.setSeason(next);
  sky.setSeason(next);
  remember("season", next);
  refresh();
}

function setIntensity(next: Intensity) {
  intensity = next;
  snow.setIntensity(next);
  remember("intensity", next);
  refresh();
}

setIntensity(intensity);
setSeason(season);

// pressing a button must not start a snowball underneath
controls.addEventListener("pointerdown", (e) => e.stopPropagation());
controls.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b) return;
  if (isSeason(b.dataset.season)) setSeason(b.dataset.season);
  else if (isIntensity(b.dataset.intensity)) setIntensity(b.dataset.intensity);
  else if (b.id === "clear") snow.clear();
});

// the snow engine follows the pointer itself; it only needs to know when it leaves.
// pointerleave doesn't bubble up to window: listen on the root element
document.documentElement.addEventListener("pointerleave", () => snow.clearPointer());

// 1–4: season, B: next snowfall strength (C, clear, is handled by the engine)
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  const s = SEASONS[Number(e.key) - 1];
  if (s) setSeason(s);
  else if (e.key.toLowerCase() === "b" && season === "winter") {
    setIntensity(INTENSITIES[(INTENSITIES.indexOf(intensity) + 1) % INTENSITIES.length]!);
  }
});

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    snow.resize();
    sky.resize();
  }, 120);
});
