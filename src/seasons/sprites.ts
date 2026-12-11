// Pre-rendered sprites for spring, summer and autumn: petals, blossoms, leaves, dandelion seeds.
// Each is drawn once per device pixel ratio, then stamped with drawImage every frame.
import { makeRng } from "../snowflake.ts";

export interface SeasonSprite {
  img: HTMLCanvasElement;
  /** Draw size (CSS px) */
  size: number;
}

function canvas(size: number, dpr: number) {
  const c = document.createElement("canvas");
  const px = Math.ceil(size * dpr);
  c.width = c.height = px;
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.translate(size / 2, size / 2);
  return { c, ctx, sprite: { img: c, size } as SeasonSprite };
}

// ---------- Spring ----------

const PETAL_COLORS: [string, string][] = [
  ["#fff4f7", "#f9b4c8"],
  ["#fff0f5", "#f49ab4"],
  ["#ffffff", "#fbc9d8"],
  ["#fff6f9", "#eea0bd"],
];

/** A cherry blossom petal: rounded, with the notch at its tip */
export function createPetalSprite(len: number, variant: number, dpr: number) {
  const size = len * 1.3;
  const { ctx, sprite } = canvas(size, dpr);
  const [inner, outer] = PETAL_COLORS[variant % PETAL_COLORS.length]!;
  const w = len * 0.72;
  const h = len;

  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.bezierCurveTo(-w * 0.75, h * 0.25, -w * 0.62, -h * 0.42, -w * 0.18, -h / 2);
  ctx.lineTo(0, -h * 0.36);
  ctx.lineTo(w * 0.18, -h / 2);
  ctx.bezierCurveTo(w * 0.62, -h * 0.42, w * 0.75, h * 0.25, 0, h / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, h / 2, 0, -h / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fill();

  // fine veins
  ctx.strokeStyle = "rgba(220, 110, 150, 0.28)";
  ctx.lineWidth = Math.max(0.5, len * 0.03);
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(0, h * 0.42);
    ctx.quadraticCurveTo(w * k * 0.3, 0, w * k * 0.42, -h * 0.34);
    ctx.stroke();
  }
  return sprite;
}

/** A whole five-petal blossom with a yellow heart */
export function createBlossomSprite(r: number, variant: number, dpr: number) {
  const size = r * 2.4;
  const { ctx, sprite } = canvas(size, dpr);
  const [inner, outer] = PETAL_COLORS[variant % PETAL_COLORS.length]!;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i / 5) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-r * 0.62, -r * 0.3, -r * 0.5, -r * 0.98, -r * 0.14, -r);
    ctx.lineTo(0, -r * 0.84);
    ctx.lineTo(r * 0.14, -r);
    ctx.bezierCurveTo(r * 0.5, -r * 0.98, r * 0.62, -r * 0.3, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, -r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#f6c945";
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#e7849f";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  return sprite;
}

// ---------- Autumn ----------

const LEAF_COLORS: [string, string][] = [
  ["#f59f00", "#d9480f"],
  ["#fcc419", "#e67700"],
  ["#e8590c", "#a61e1e"],
  ["#d9480f", "#862e12"],
  ["#c0a03a", "#7c5a1e"],
  ["#f08c00", "#b8410b"],
];

export type LeafShape = "maple" | "oak" | "birch";
export const LEAF_SHAPES: LeafShape[] = ["maple", "maple", "oak", "birch"];

/** Leaf outline, pointing up, stem at the bottom */
function leafPath(ctx: CanvasRenderingContext2D, shape: LeafShape, r: number, rng: () => number) {
  ctx.beginPath();
  if (shape === "maple") {
    // five pointed lobes with small teeth
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2;
      const a = t - Math.PI / 2;
      // lobes at 0°, ±72°, ±144° from the top; the bottom (180°) stays short for the stem
      const lobe = Math.pow(Math.abs(Math.cos(2.5 * t)), 0.55);
      const bottom = 1 - 0.55 * Math.pow(Math.max(0, -Math.cos(t)), 6);
      const teeth = 1 + 0.06 * Math.sin(t * 25);
      const rr = r * (0.42 + 0.58 * lobe) * bottom * teeth;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else if (shape === "oak") {
    // long, with rounded wavy lobes
    const n = 64;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2;
      const a = t - Math.PI / 2;
      const wave = 1 + 0.16 * Math.cos(t * 7);
      const x = Math.cos(a) * r * 0.55 * wave;
      const y = Math.sin(a) * r * wave;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    // birch: an oval leaf with a pointed tip and fine serration
    const n = 56;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2;
      const a = t - Math.PI / 2;
      const tip = 1 + 0.25 * Math.pow(Math.max(0, Math.cos(t)), 8);
      const serr = 1 + 0.035 * Math.sin(t * 30 + rng());
      const x = Math.cos(a) * r * 0.68 * serr;
      const y = Math.sin(a) * r * 0.92 * tip * serr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

export function createLeafSprite(shape: LeafShape, r: number, variant: number, dpr: number) {
  const size = r * 2.6;
  const { ctx, sprite } = canvas(size, dpr);
  const rng = makeRng(7000 + variant * 131);
  const [light, dark] = LEAF_COLORS[variant % LEAF_COLORS.length]!;

  // stem
  ctx.strokeStyle = dark;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(0.8, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.45);
  ctx.quadraticCurveTo(r * 0.05, r * 0.9, -r * 0.06, r * 1.2);
  ctx.stroke();

  leafPath(ctx, shape, r, rng);
  const g = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.fill();

  // autumn speckles and a slightly dried edge
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(90, 40, 10, ${0.12 + rng() * 0.18})`;
    ctx.beginPath();
    ctx.arc((rng() - 0.5) * r * 1.2, (rng() - 0.5) * r * 1.4, r * (0.04 + rng() * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(80, 35, 10, 0.35)";
  ctx.lineWidth = r * 0.12;
  leafPath(ctx, shape, r, makeRng(7000 + variant * 131));
  ctx.stroke();
  ctx.restore();

  // veins: a midrib and side veins
  ctx.strokeStyle = "rgba(255, 235, 190, 0.45)";
  ctx.lineWidth = Math.max(0.6, r * 0.045);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.45);
  ctx.lineTo(0, -r * 0.85);
  if (shape === "maple") {
    for (const a of [-0.75, 0.75, -1.9, 1.9]) {
      ctx.moveTo(0, r * 0.2);
      ctx.lineTo(Math.sin(a) * r * 0.85, r * 0.2 - Math.cos(a) * r * 0.85);
    }
  } else {
    for (let k = -0.5; k <= 0.3; k += 0.2) {
      for (const side of [-1, 1]) {
        ctx.moveTo(0, k * r);
        ctx.lineTo(side * r * 0.42, (k - 0.28) * r);
      }
    }
  }
  ctx.stroke();
  return sprite;
}

// ---------- Summer ----------

/** A dandelion seed: a tiny seed, a thin stalk and a white parachute */
export function createSeedSprite(r: number, dpr: number) {
  const size = r * 2.6;
  const { ctx, sprite } = canvas(size, dpr);
  const top = -r * 0.35;

  // seed and stalk
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = Math.max(0.5, r * 0.035);
  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.lineTo(0, r * 0.85);
  ctx.stroke();
  ctx.fillStyle = "#9a7b4f";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.95, r * 0.06, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // parachute of fine filaments, each tipped with a soft dot
  const n = 22;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = Math.max(0.35, r * 0.022);
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI;
    const len = r * (0.78 + 0.12 * Math.sin(i * 2.1));
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(Math.cos(a) * len, top + Math.sin(a) * len * 0.75);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI;
    const len = r * (0.78 + 0.12 * Math.sin(i * 2.1));
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, top + Math.sin(a) * len * 0.75, Math.max(0.5, r * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  return sprite;
}

/** A soft glowing mote of pollen or summer light */
export function createGlowSprite(r: number, color: string, dpr: number) {
  const size = r * 2;
  const { ctx, sprite } = canvas(size, dpr);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(0.25, color.replace(/[\d.]+\)$/, "0.55)"));
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  return sprite;
}
