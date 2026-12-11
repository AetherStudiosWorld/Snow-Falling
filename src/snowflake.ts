// Six-fold symmetric snow crystals, plus fluffy clumps and dots.
// Each shape is drawn once to a small canvas and reused as a sprite.

export type Rng = () => number;

/** Small seeded random number generator (mulberry32). */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Branch {
  /** Position along the main arm (0..1) */
  at: number;
  /** Side branch length, relative to the radius */
  len: number;
  /** Branch angle */
  angle: number;
}

interface Crystal {
  branches: Branch[];
  /** Size of the hexagonal plate in the center (0 = none) */
  plate: number;
  /** Small "leaf" near the tip of each arm */
  tipLeaf: boolean;
  lineWidth: number;
}

function designCrystal(rng: Rng): Crystal {
  const count = 1 + Math.floor(rng() * 3);
  const branches: Branch[] = [];
  for (let i = 0; i < count; i++) {
    const at = 0.3 + (i / count) * 0.5 + rng() * 0.1;
    branches.push({
      at,
      // branches get shorter toward the tip — looks natural
      len: (0.18 + rng() * 0.28) * (1.1 - at * 0.6),
      angle: (Math.PI / 3) * (0.8 + rng() * 0.35),
    });
  }
  return {
    branches,
    plate: rng() < 0.4 ? 0.1 + rng() * 0.12 : 0,
    tipLeaf: rng() < 0.4,
    lineWidth: 0.07 + rng() * 0.03,
  };
}

function drawArm(ctx: CanvasRenderingContext2D, r: number, c: Crystal) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r, 0);

  for (const b of c.branches) {
    const x = r * b.at;
    const l = r * b.len;
    const dx = Math.cos(b.angle) * l;
    const dy = Math.sin(b.angle) * l;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + dx, dy);
    ctx.moveTo(x, 0);
    ctx.lineTo(x + dx, -dy);
  }

  if (c.tipLeaf) {
    const l = r * 0.14;
    ctx.moveTo(r * 0.86, 0);
    ctx.lineTo(r * 0.86 + l * 0.5, l * 0.6);
    ctx.moveTo(r * 0.86, 0);
    ctx.lineTo(r * 0.86 + l * 0.5, -l * 0.6);
  }
  ctx.stroke();
}

/** Thin outline color so white snow stays visible on light backgrounds (white windows) */
const EDGE = "rgba(105, 125, 160, 0.42)";

function makeCanvas(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext("2d")! };
}

/**
 * One crystal sprite: pure white, crisp (no blur), six-fold symmetric.
 * @param radius radius in px (keep it small so flakes don't get too big)
 */
export function createSnowflakeSprite(radius: number, seed: number, dpr: number): HTMLCanvasElement {
  const crystal = designCrystal(makeRng(seed));
  const pad = 2;
  const { canvas, ctx } = makeCanvas(Math.ceil((radius + pad) * 2 * dpr));
  ctx.scale(dpr, dpr);
  ctx.translate(radius + pad, radius + pad);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const width = Math.max(0.9, radius * crystal.lineWidth * 1.25);

  // thin outline first, then the white shape on top
  for (const [color, w] of [
    [EDGE, width + 1.3],
    ["#ffffff", width],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = w;
    if (crystal.plate > 0) {
      const p = radius * crystal.plate;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.lineTo(Math.cos(a) * p, Math.sin(a) * p);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      drawArm(ctx, radius, crystal);
      ctx.restore();
    }
  }
  return canvas;
}

/** Irregular white shape made of several circles, with an outline */
function blob(ctx: CanvasRenderingContext2D, parts: [number, number, number][]) {
  ctx.beginPath();
  for (const [x, y, r] of parts) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

/** Distant snow: a small, crisp white dot. */
export function createDotSprite(radius: number, dpr: number): HTMLCanvasElement {
  const half = radius + 1;
  const { canvas, ctx } = makeCanvas(Math.ceil(half * 2 * dpr));
  ctx.scale(dpr, dpr);
  blob(ctx, [[half, half, radius]]);
  return canvas;
}

/**
 * In real snowfall most flakes are clusters of crystals stuck together —
 * they look like irregular round tufts of white.
 */
export function createClumpSprite(radius: number, seed: number, dpr: number): HTMLCanvasElement {
  const rng = makeRng(seed);
  const half = radius + 1.5;
  const { canvas, ctx } = makeCanvas(Math.ceil(half * 2 * dpr));
  ctx.scale(dpr, dpr);
  const parts: [number, number, number][] = [[half, half, radius * 0.62]];
  const n = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.8;
    const r = radius * (0.3 + rng() * 0.22);
    const d = radius - r;
    parts.push([half + Math.cos(a) * d * (0.7 + rng() * 0.3), half + Math.sin(a) * d * (0.7 + rng() * 0.3), r]);
  }
  blob(ctx, parts);
  return canvas;
}
