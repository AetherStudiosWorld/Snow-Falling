// Pieces of shattered snowballs: they scatter, crumble on impact and sink back into the snow.
import { SNOW_UNIT_AREA } from "../drift.ts";
import { drawChunk } from "./draw.ts";
import { clamp, rnd } from "./math.ts";
import type { Particles } from "./particles.ts";
import { GRAVITY, type Chunk, type World } from "./types.ts";

/** Share of a ball's volume that returns to the ground snow */
const RETURNED_SNOW = 0.65;

export function createFragments(world: World, fx: Particles) {
  const chunks: Chunk[] = [];

  function addChunk(x: number, y: number, vx: number, vy: number, r: number, big: boolean, snow: number) {
    const pts: number[] = [];
    for (let k = 0; k < (big ? 8 : 6); k++) pts.push(rnd(0.72, 1.1));
    chunks.push({
      x,
      y,
      vx,
      vy,
      r,
      rot: Math.random() * Math.PI * 2,
      vr: rnd(-0.17, 0.17),
      pts,
      big,
      grounded: false,
      wait: rnd(8, 53),
      sink: 0,
      snow,
    });
  }

  /** Replaces a ball with tiny crumbs plus a few medium chunks */
  function burstBall(x: number, y: number, r: number, impact: number) {
    const power = 0.55 + Math.min(impact, 25) / 24;
    const totalSnow = (Math.PI * r * r * RETURNED_SNOW) / SNOW_UNIT_AREA;
    const bigN = r > 22 ? Math.round(r / 16) : 0;
    const tinyN = Math.round(14 + r * 0.9);
    // a medium chunk carries as much snow as 6 crumbs
    const each = totalSnow / (tinyN + bigN * 6);

    for (let i = 0; i < tinyN + bigN; i++) {
      const big = i < bigN;
      const a = -Math.PI / 2 + rnd(-0.75, 0.75) * Math.PI;
      const sp = (big ? rnd(1, 3.5) : rnd(0.8, 5.3)) * power;
      const d = Math.sqrt(Math.random()) * r * 0.85;
      const pa = Math.random() * Math.PI * 2;
      addChunk(
        x + Math.cos(pa) * d,
        y + Math.sin(pa) * d * 0.8,
        Math.cos(a) * sp + rnd(-0.5, 0.5),
        Math.sin(a) * sp - 0.5,
        big ? r * rnd(0.13, 0.21) : rnd(1.1, 2.5 + r * 0.035),
        big,
        big ? each * 6 : each,
      );
    }
  }

  /** A medium chunk hits the ground and breaks into crumbs */
  function crumble(c: Chunk) {
    const n = Math.round(5 + c.r * 0.5);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rnd(-0.6, 0.6) * Math.PI;
      const sp = rnd(0.6, 2.8);
      addChunk(
        c.x + rnd(-0.5, 0.5) * c.r,
        c.y - Math.random() * c.r * 0.5,
        Math.cos(a) * sp + c.vx * 0.3,
        Math.sin(a) * sp,
        rnd(1, 2.2 + c.r * 0.12),
        false,
        c.snow / n,
      );
    }
    fx.puff(c.x, c.y + c.r * 0.5, 5, 1, 2.5);
  }

  /** The clearing wind lifts every chunk left of x */
  function blowAway(x: number, wind: number) {
    for (const c of chunks) {
      if (c.x >= x || c.sink > 0) continue;
      c.vx += wind * 0.6;
      if (c.grounded) {
        c.vy = rnd(-3.5, -1.5);
        c.grounded = false;
      }
    }
  }

  function update(dt: number) {
    const W = world.width();
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i]!;

      // sinking: settles into the snow, fades and feeds the ground layer
      if (c.sink > 0) {
        const step = 0.022 * dt;
        c.sink = Math.min(1, c.sink + step);
        world.addSnow(c.x, c.snow * step);
        c.y = world.groundAt(c.x) - c.r * 0.6 + c.sink * c.r * 1.4;
        if (c.sink >= 1) chunks.splice(i, 1);
        continue;
      }

      c.vy += GRAVITY * dt;
      c.vx *= Math.pow(0.995, dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.x < c.r || c.x > W - c.r) {
        c.x = clamp(c.x, c.r, W - c.r);
        c.vx = -c.vx * 0.2;
      }

      const gy = world.groundAt(c.x) - c.r * 0.6;
      if (c.y < gy) continue;
      if (c.big && c.vy > 2) {
        crumble(c);
        chunks.splice(i, 1);
        continue;
      }
      if (!c.grounded && c.vy > 3 && Math.random() < 0.3) fx.puff(c.x, gy + c.r, 1, 0.6, 1.5);
      c.y = gy;
      c.vy = 0;
      c.grounded = true;
      // slides to a stop, waits a moment, then sinks in
      c.vx *= Math.pow(0.7, dt);
      c.vr = c.vx / Math.max(1, c.r);
      if (Math.abs(c.vx) < 0.25) {
        c.wait -= dt;
        if (c.wait <= 0) c.sink = 0.001;
      }
    }
  }

  return {
    burstBall,
    blowAway,
    update,
    draw(ctx: CanvasRenderingContext2D) {
      for (const c of chunks) drawChunk(ctx, c);
    },
  };
}
