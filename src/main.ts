// Browser version: a night-sky backdrop with snow.
import { createNoise2D } from "simplex-noise";
import { makeRng } from "./snowflake.ts";
import { SEASONS } from "./seasons/index.ts";
import { startSnow } from "./snow.ts";

const skyCanvas = document.getElementById("sky") as HTMLCanvasElement;
const snowCanvas = document.getElementById("snow") as HTMLCanvasElement;
const sky = skyCanvas.getContext("2d")!;
const noise2D = createNoise2D(makeRng(2026));

let W = 0;
let H = 0;

// ---------- Sky backdrop (redrawn on resize) ----------
function drawSky() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  skyCanvas.width = Math.round(W * dpr);
  skyCanvas.height = Math.round(H * dpr);
  sky.setTransform(dpr, 0, 0, dpr, 0, 0);

  const g = sky.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#050a1a");
  g.addColorStop(0.55, "#10204a");
  g.addColorStop(1, "#2b4575");
  sky.fillStyle = g;
  sky.fillRect(0, 0, W, H);

  // stars
  const srng = makeRng(42);
  const starCount = Math.round((W * H) / 5000);
  for (let i = 0; i < starCount; i++) {
    const x = srng() * W;
    const y = srng() * H * 0.65;
    const r = srng() * 1.1 + 0.2;
    sky.fillStyle = `rgba(255,255,255,${0.15 + srng() * 0.6})`;
    sky.beginPath();
    sky.arc(x, y, r, 0, Math.PI * 2);
    sky.fill();
  }

  // moon
  const mx = W * 0.82;
  const my = H * 0.16;
  const mr = Math.min(W, H) * 0.045;
  const glow = sky.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 6);
  glow.addColorStop(0, "rgba(220,235,255,0.35)");
  glow.addColorStop(1, "rgba(220,235,255,0)");
  sky.fillStyle = glow;
  sky.fillRect(0, 0, W, H);
  sky.fillStyle = "#f3f6ff";
  sky.beginPath();
  sky.arc(mx, my, mr, 0, Math.PI * 2);
  sky.fill();

  // hills
  drawHills(H * 0.78, "#1b2d55", 0.004, 40, 7);
  drawHills(H * 0.86, "#14223f", 0.007, 30, 13);

  // pines
  const trng = makeRng(7);
  const treeCount = Math.max(6, Math.round(W / 90));
  for (let i = 0; i < treeCount; i++) {
    const x = trng() * W;
    const h = 50 + trng() * 90;
    drawPine(x, H * 0.9 + trng() * H * 0.06, h);
  }
}

function drawHills(baseY: number, color: string, freq: number, amp: number, seed: number) {
  sky.beginPath();
  sky.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    sky.lineTo(x, baseY + noise2D(x * freq, seed) * amp);
  }
  sky.lineTo(W, H);
  sky.closePath();
  sky.fillStyle = color;
  sky.fill();
}

function drawPine(x: number, baseY: number, h: number) {
  const w = h * 0.42;
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const top = baseY - h + (t * h) / (tiers + 0.6);
    const bottom = top + h / 2.4;
    const half = (w / 2) * ((t + 1.4) / (tiers + 0.4));
    sky.beginPath();
    sky.moveTo(x, top);
    sky.lineTo(x + half, bottom);
    sky.lineTo(x - half, bottom);
    sky.closePath();
    sky.fillStyle = "#0b1730";
    sky.fill();

    // snow on the branches
    sky.beginPath();
    sky.moveTo(x, top);
    sky.lineTo(x + half * 0.55, top + (bottom - top) * 0.55);
    sky.lineTo(x, top + (bottom - top) * 0.4);
    sky.lineTo(x - half * 0.55, top + (bottom - top) * 0.55);
    sky.closePath();
    sky.fillStyle = "rgba(225, 236, 255, 0.75)";
    sky.fill();
  }
  sky.fillStyle = "#0b1730";
  sky.fillRect(x - h * 0.03, baseY - 2, h * 0.06, h * 0.12);
}

const snow = startSnow(snowCanvas);
drawSky();

// the snow engine follows the pointer itself (pointermove); it only needs to know when it leaves
const clearBtn = document.getElementById("clear");
clearBtn?.addEventListener("pointerdown", (e) => e.stopPropagation());
clearBtn?.addEventListener("click", () => snow.clear());
// pointerleave doesn't bubble up to window: listen on the root element
document.documentElement.addEventListener("pointerleave", () => snow.clearPointer());
// keys 1–4 switch the season: winter, spring, summer, autumn
window.addEventListener("keydown", (e) => {
  const s = SEASONS[Number(e.key) - 1];
  if (s && !e.ctrlKey && !e.altKey && !e.metaKey) snow.setSeason(s);
});

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    snow.resize();
    drawSky();
  }, 120);
});
