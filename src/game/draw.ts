// Drawing: snowballs, snowman decorations and shattered chunks.
import { clamp, easeOutCubic } from "./math.ts";
import type { Ball, Chunk, Snowman } from "./types.ts";

type Ctx = CanvasRenderingContext2D;

const TWIG = "#5a3b22";
const TWIG_LIGHT = "rgba(160, 112, 72, 0.7)";
/** Seconds the decorations take to fade in once the snowman is built */
const APPEAR_S = 0.6;

/** Upward offset while the snowman hops */
export function hopOffset(s: Snowman | null) {
  if (!s || s.hop <= 0) return 0;
  return -Math.sin((1 - s.hop) * Math.PI) * 38;
}

/** Irregular circle path (the rim turns as the ball rolls) */
function blobPath(ctx: Ctx, r: number, edge: number[], rot: number) {
  const n = edge.length;
  const pt = (k: number) => {
    const i = ((k % n) + n) % n;
    const a = (i / n) * Math.PI * 2 + rot;
    return [Math.cos(a) * r * edge[i]!, Math.sin(a) * r * edge[i]!] as const;
  };
  ctx.beginPath();
  const [x0, y0] = pt(0);
  const [x1, y1] = pt(1);
  ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
  for (let k = 1; k <= n; k++) {
    const [cx, cy] = pt(k);
    const [nx, ny] = pt(k + 1);
    ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
  }
  ctx.closePath();
}

/** Matte, grainy snowball — no shadow, no glossy highlight */
export function drawBall(ctx: Ctx, b: Ball, yOff: number) {
  const r = b.r * easeOutCubic(b.pop);
  if (r <= 0.5) return;
  const sq = clamp(b.squash, 0, 0.1);

  ctx.save();
  // squash around the contact point at the bottom
  ctx.translate(b.x, b.y + yOff + r);
  ctx.rotate(b.tilt);
  ctx.scale(1 + sq, 1 - sq);
  ctx.translate(0, -r);

  blobPath(ctx, r, b.edge, b.angle);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.5, 0, -r * 0.1, -r * 0.15, r * 1.3);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.5, "#f2f6fc");
  g.addColorStop(1, "#dce4f2");
  ctx.fillStyle = g;
  ctx.fill();

  // grains and bumps that rotate with the ball
  ctx.save();
  ctx.clip();
  for (const sp of b.spots) {
    const a = sp.a + b.angle;
    if (sp.kind === "lump") ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
    else if (sp.kind === "pit") ctx.fillStyle = "rgba(150, 170, 210, 0.28)";
    else ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.beginPath();
    ctx.arc(Math.cos(a) * sp.d * r, Math.sin(a) * sp.d * r, Math.max(sp.kind === "lump" ? 1.5 : 0.6, sp.s * r), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // faint rim so the ball reads against the snow drift
  ctx.strokeStyle = "rgba(150, 170, 210, 0.3)";
  ctx.lineWidth = 1;
  blobPath(ctx, r, b.edge, b.angle);
  ctx.stroke();

  ctx.restore();
}

/** Cheap deterministic noise in 0..1 */
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/** A lump of coal pressed into the snow: rounded, irregular, with a glint */
function coal(ctx: Ctx, x: number, y: number, r: number, seed: number) {
  if (r <= 0.3) return;

  // the snow is pressed in slightly around the stone
  ctx.fillStyle = "rgba(130, 150, 190, 0.22)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.08, y + r * 0.12, r * 1.22, r * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // stone body: a smooth blob through irregular points
  const n = 9;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed;
    const rr = r * (0.8 + 0.22 * hash(seed * 3.1 + i));
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const [cx, cy] = pts[i % n]!;
    const [nx, ny] = pts[(i + 1) % n]!;
    const mx = (cx + nx) / 2;
    const my = (cy + ny) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(cx, cy, mx, my);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.1);
  g.addColorStop(0, "#5a6175");
  g.addColorStop(0.45, "#262b38");
  g.addColorStop(1, "#0c0f16");
  ctx.fillStyle = g;
  ctx.fill();

  // a sharp glint and a faint second facet
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.38, r * 0.2, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.28, y + r * 0.05, r * 0.14, r * 0.22, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Twig arms: a bent branch with a fork near the end and small twigs at the tip */
function drawArms(ctx: Ctx, s: Snowman, mx: number, my: number, mr: number) {
  const breathe = Math.sin(s.t * 2) * 0.015;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const side of [-1, 1]) {
    const wave = side === 1 && s.wave > 0 ? Math.sin(s.wave * Math.PI * 6) * 0.5 * Math.sin(s.wave * Math.PI) : 0;
    const ang = (side === 1 ? -0.5 : Math.PI + 0.5) - wave - side * breathe * 4;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const sx = mx + side * mr * 0.8;
    const sy = my - mr * 0.22;
    const len = mr * 1.05;
    const ex = sx + cos * len;
    const ey = sy + sin * len;
    const f = len * 0.3;
    const kx = sx + cos * len * 0.62;
    const ky = sy + sin * len * 0.62;
    const w = Math.max(2.2, mr * 0.08);

    const branch = () => {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + cos * len * 0.45, sy + sin * len * 0.45 - len * 0.06, ex, ey);
      ctx.moveTo(kx, ky);
      ctx.quadraticCurveTo(kx + Math.cos(ang - 0.5 * side) * f * 0.6, ky + Math.sin(ang - 0.5 * side) * f * 0.6 - 2, kx + Math.cos(ang - 0.8 * side) * f, ky + Math.sin(ang - 0.8 * side) * f);
      for (const d of [0.55, -0.45]) {
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + Math.cos(ang + d) * f * 0.7, ey + Math.sin(ang + d) * f * 0.7);
      }
    };

    ctx.strokeStyle = TWIG;
    ctx.lineWidth = w;
    branch();
    ctx.stroke();
    // bark highlight along the top
    ctx.strokeStyle = TWIG_LIGHT;
    ctx.lineWidth = w * 0.3;
    ctx.save();
    ctx.translate(0, -w * 0.25);
    branch();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Carrot nose: tapered, ridged, pointing where the snowman looks */
function drawNose(ctx: Ctx, s: Snowman, nx: number, ny: number, hr: number) {
  const dir = Math.abs(s.lookX) < 0.25 ? (s.lookX >= 0 ? 0.25 : -0.25) : s.lookX;
  const len = hr * 0.7 * dir;
  const half = hr * 0.095;
  const tipX = nx + len;
  const tipY = ny + half * 0.35 + s.lookY * hr * 0.08;

  // where it pokes into the snow
  ctx.fillStyle = "rgba(130, 150, 190, 0.25)";
  ctx.beginPath();
  ctx.ellipse(nx, ny + half * 0.15, half * 0.75, half * 1.25, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(nx, ny - half);
  ctx.bezierCurveTo(nx + len * 0.35, ny - half * 0.95, nx + len * 0.8, tipY - half * 0.25, tipX, tipY);
  ctx.bezierCurveTo(nx + len * 0.8, tipY + half * 0.2, nx + len * 0.35, ny + half * 0.95, nx, ny + half);
  ctx.closePath();
  const g = ctx.createLinearGradient(nx, ny - half, nx, ny + half);
  g.addColorStop(0, "#ffb15e");
  g.addColorStop(0.45, "#f58425");
  g.addColorStop(1, "#c85a10");
  ctx.fillStyle = g;
  ctx.fill();

  // growth ridges across the carrot
  ctx.strokeStyle = "rgba(150, 65, 10, 0.5)";
  ctx.lineWidth = Math.max(0.8, hr * 0.012);
  ctx.lineCap = "round";
  for (const k of [0.22, 0.42, 0.62]) {
    const lx = nx + len * k;
    const w = half * (1 - k * 0.85);
    ctx.beginPath();
    ctx.moveTo(lx, ny - w * 0.8);
    ctx.quadraticCurveTo(lx + Math.sign(len) * w * 0.35, ny, lx, ny + w * 0.5);
    ctx.stroke();
  }
}

function drawFace(ctx: Ctx, s: Snowman, hx: number, hy: number, hr: number) {
  // the face turns slightly toward where the snowman is looking
  const fx = hx + s.lookX * hr * 0.12;
  const fy = hy + s.lookY * hr * 0.06;
  const hopK = s.hop > 0 ? Math.sin((1 - s.hop) * Math.PI) : 0;

  // coal eyes; blinking squeezes them, hopping opens them wide
  const open = s.blink > 0 ? Math.max(0.15, Math.abs(Math.cos(s.blink * Math.PI))) : 1;
  for (const side of [-1, 1]) {
    const ex = fx + side * hr * 0.3;
    const ey = fy - hr * 0.2;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(1, open);
    coal(ctx, 0, 0, hr * (0.105 + hopK * 0.02), side * 1.3 + 0.4);
    ctx.restore();
  }

  // soft rosy cheeks
  for (const side of [-1, 1]) {
    const cx = fx + side * hr * 0.52;
    const cy = fy + hr * 0.12;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr * 0.15);
    g.addColorStop(0, "rgba(255, 130, 150, 0.32)");
    g.addColorStop(1, "rgba(255, 130, 150, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, hr * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // smile of coal pebbles, bigger in the middle; it widens while hopping
  const n = 7;
  const spread = 0.5 + hopK * 0.12;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const a = Math.PI * (0.5 - spread / 2 + u * spread);
    const size = hr * (0.045 + 0.016 * Math.sin(u * Math.PI));
    coal(ctx, fx + Math.cos(a) * hr * 0.44, fy - hr * 0.02 + Math.sin(a) * hr * 0.42, size, i * 1.9 + 0.7);
  }

  drawNose(ctx, s, fx, fy + hr * 0.02, hr);
}

/** Snowman decorations: coal eyes, smile and buttons, carrot nose, twig arms — they fade in once it's built */
export function drawSnowmanParts(ctx: Ctx, s: Snowman) {
  const yOff = hopOffset(s);
  const { mid, head } = s;
  const appear = easeOutCubic(clamp(s.t / APPEAR_S, 0, 1));
  const alpha = appear * (1 - s.vanish);
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  drawArms(ctx, s, mid.x, mid.y + yOff, mid.r);
  for (let i = 0; i < 3; i++) {
    coal(ctx, mid.x, mid.y + yOff - mid.r * 0.4 + i * mid.r * 0.38, mid.r * (0.085 - i * 0.006), i * 2.1 + 0.5);
  }
  drawFace(ctx, s, head.x, head.y + yOff, head.r);
  ctx.restore();
}

export function drawChunk(ctx: Ctx, c: Chunk) {
  const alpha = 1 - c.sink;
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(c.x, c.y);
  ctx.rotate(c.rot);
  if (c.r < 2.2) {
    ctx.fillStyle = "#f2f6fd";
    ctx.beginPath();
    ctx.arc(0, 0, c.r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.4, 0, 0, 0, c.r * 1.2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#dfe7f4");
    ctx.fillStyle = g;
    ctx.beginPath();
    c.pts.forEach((f, k) => {
      const a = (k / c.pts.length) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * c.r * f, Math.sin(a) * c.r * f);
    });
    ctx.closePath();
    ctx.fill();
    if (c.r > 4) {
      ctx.strokeStyle = "rgba(150, 170, 210, 0.3)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}
