// Snow puffs and sparkles.
import { rnd } from "./math.ts";

interface Particle {
  kind: "puff" | "sparkle";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  /** "r,g,b" */
  color: string;
}

const WHITE = "255,255,255";
const SPARKLE_COLORS = ["255,236,150", WHITE, "180,220,255", "255,190,210"] as const;
const pickColor = () => SPARKLE_COLORS[Math.floor(Math.random() * SPARKLE_COLORS.length)]!;

export function createParticles(ctx: CanvasRenderingContext2D) {
  const list: Particle[] = [];

  /** A burst of snow from one point */
  function puff(x: number, y: number, n: number, spread = 1.5, size = 3) {
    for (let i = 0; i < n; i++) {
      list.push({
        kind: "puff",
        x: x + rnd(-3, 3),
        y,
        vx: rnd(-1, 1) * spread,
        vy: -Math.random() * 2.2 * spread,
        life: 0,
        max: rnd(30, 60),
        size: size * rnd(0.5, 1.5),
        color: WHITE,
      });
    }
  }

  /** A single snow grain with an explicit velocity */
  function flake(x: number, y: number, vx: number, vy: number, size: number, max: number) {
    list.push({ kind: "puff", x, y, vx, vy, life: 0, max, size, color: WHITE });
  }

  function sparkles(x: number, y: number, n: number, radius: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(1, 4.5);
      list.push({
        kind: "sparkle",
        x: x + Math.cos(a) * radius * 0.3,
        y: y + Math.sin(a) * radius * 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.2,
        life: 0,
        max: rnd(50, 90),
        size: rnd(3, 7),
        color: pickColor(),
      });
    }
  }

  function sparkle(x: number, y: number, vx: number, vy: number) {
    list.push({ kind: "sparkle", x, y, vx, vy, life: 0, max: rnd(40, 70), size: rnd(2, 5), color: WHITE });
  }

  function update(dt: number) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]!;
      p.life += dt;
      if (p.life >= p.max) {
        list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "puff") {
        p.vy += 0.06 * dt;
        p.vx *= 0.97;
      } else {
        p.vy += 0.03 * dt;
        p.vx *= 0.96;
        p.vy *= 0.97;
      }
    }
  }

  function drawStar(x: number, y: number, size: number, rot: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? size : size * 0.3;
      const a = (i * Math.PI) / 4;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    for (const p of list) {
      const k = 1 - p.life / p.max;
      if (p.kind === "puff") {
        ctx.fillStyle = `rgba(${p.color},${0.85 * k})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - k * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const twinkle = 0.6 + 0.4 * Math.sin(p.life * 0.5);
        ctx.fillStyle = `rgba(${p.color},${k * twinkle})`;
        drawStar(p.x, p.y, p.size * (0.4 + k * 0.6), p.life * 0.08);
      }
    }
  }

  return { puff, flake, sparkles, sparkle, update, draw };
}

export type Particles = ReturnType<typeof createParticles>;
