// Snow on top of other apps' windows.
// Snow piles up along the window's top edge (following its rounded corners) and moves with it.
// Shake the window and the snow flies off in clumps that break apart on the ground.
// When a window closes, minimizes or maximizes, all of its snow falls down.
import { createDrift, DRIFT_STEP, SNOW_UNIT_AREA, type Drift } from "./drift.ts";

/** In overlay coordinates, topmost window first */
export interface AppWindow {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Maximized or fullscreen: holds no snow, only hides windows behind it */
  solid: boolean;
}

/** Deepest snow on a window (px) */
const SURFACE_MAX = 48;
/** Windows collect snow faster than the ground so it shows up soon, capped at SURFACE_MAX */
const SURFACE_GAIN = 3;
/** Window corner radius: GNOME (libadwaita) ~12px, Windows 11 — 8px */
const CORNER_R = typeof navigator !== "undefined" && /Win/.test(navigator.platform) ? 8 : 12;
/** Thinner snow isn't drawn (it would look like a stray line on the window) */
const MIN_VISIBLE = 1.2;
/** A velocity change this sharp (px/frame) counts as a shake */
const JOLT_MIN = 10;
const JOLT_MAX_SHED = 0.9;
/** No new position for this long means the window stopped (ms) */
const STOP_AFTER_MS = 90;
/** Positions arrive ~30 times/s; in between the motion is extrapolated (ms) */
const EXTRAPOLATE_MS = 45;
/** Snow from this many columns forms one clump */
const CLUMP_COLUMNS = 5;
const GRAVITY = 0.38;

interface Surface {
  win: AppWindow;
  drift: Drift;
  /** Smoothed velocity (px/frame) */
  vx: number;
  vy: number;
  lastAt: number;
  /** Visible spans of the top edge (window-local x), not covered by windows above */
  exposed: [number, number][];
}

interface Clump {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Snow area added where it lands (px²) */
  area: number;
  rot: number;
  /** A small crumb — doesn't break again on impact */
  crumb: boolean;
}

export interface SurfaceHooks {
  accumulation: number;
  groundAt(x: number): number;
  /** A clump reached the ground */
  landOnGround(x: number, area: number): void;
}

/** Removes [cutA, cutB] from a list of [a, b] spans */
export function subtract(segs: [number, number][], cutA: number, cutB: number) {
  const out: [number, number][] = [];
  for (const [a, b] of segs) {
    if (cutB <= a || cutA >= b) out.push([a, b]);
    else {
      if (cutA > a) out.push([a, cutA]);
      if (cutB < b) out.push([cutB, b]);
    }
  }
  return out;
}

/** Rounded corner: near the window's side the top edge curves down */
export function cornerDrop(lx: number, w: number) {
  const d = Math.min(lx, w - lx);
  if (d >= CORNER_R) return 0;
  const k = CORNER_R - Math.max(0, d);
  return CORNER_R - Math.sqrt(CORNER_R * CORNER_R - k * k);
}

export function createSurfaces(hooks: SurfaceHooks) {
  const surfaces = new Map<number, Surface>();
  const clumps: Clump[] = [];

  /** Where the window probably is right now (motion continues between updates) */
  function posOf(s: Surface, now: number) {
    const t = Math.min(now - s.lastAt, EXTRAPOLATE_MS) / 16.67;
    return { x: s.win.x + s.vx * t, y: s.win.y + s.vy * t };
  }

  /** Turns `fraction` of the snow into big clumps flying with velocity (vx, vy) */
  function shed(s: Surface, fraction: number, vx: number, vy: number, fromX = 0, toX = Infinity) {
    const removed = s.drift.shed(fraction, fromX, toX);
    const { w } = s.win;
    for (let i = 0; i < removed.length; i += CLUMP_COLUMNS) {
      let area = 0;
      let depth = 0;
      for (let k = i; k < Math.min(removed.length, i + CLUMP_COLUMNS); k++) {
        area += removed[k]! * DRIFT_STEP;
        depth = Math.max(depth, removed[k]!);
      }
      if (area < 3) continue;
      const lx = Math.min(w, (i + Math.random() * CLUMP_COLUMNS) * DRIFT_STEP);
      clumps.push({
        x: s.win.x + lx,
        y: s.win.y + cornerDrop(lx, w) - depth * 0.5,
        vx: vx * (0.8 + Math.random() * 0.3) + (Math.random() - 0.5) * 1.2,
        vy: Math.min(vy, 0) * 0.7 - Math.random() * 1.2,
        r: Math.min(11, Math.max(2, Math.sqrt(area / Math.PI))),
        area,
        rot: Math.random() * Math.PI * 2,
        crumb: false,
      });
    }
  }

  /** New velocity: a sharp change throws the snow off with the old velocity (inertia) */
  function jolt(s: Surface, nvx: number, nvy: number) {
    const dv = Math.hypot(nvx - s.vx, nvy - s.vy);
    if (dv > JOLT_MIN) shed(s, Math.min(JOLT_MAX_SHED, (dv - JOLT_MIN) * 0.05), s.vx, s.vy);
    s.vx = nvx;
    s.vy = nvy;
  }

  function setWindows(list: AppWindow[], now = performance.now()) {
    const seen = new Set<number>();
    for (const w of list) {
      seen.add(w.id);
      const s = surfaces.get(w.id);
      if (w.solid) {
        // became maximized/fullscreen — the snow falls off
        if (s) {
          shed(s, 1, 0, 0);
          surfaces.delete(w.id);
        }
        continue;
      }
      if (!s) {
        const drift = createDrift({
          maxHeight: SURFACE_MAX,
          accumulation: hooks.accumulation,
          minHeight: 0,
          initial: 0,
          edges: true,
        });
        drift.resize(w.w);
        surfaces.set(w.id, { win: w, drift, vx: 0, vy: 0, lastAt: now, exposed: [] });
        continue;
      }
      if (w.w !== s.win.w) {
        // resized, not moved; when it narrows the snow past the new edge falls
        if (w.w < s.win.w) shed(s, 1, 0, 0, w.w);
        s.drift.resize(w.w);
        s.vx = s.vy = 0;
      } else if (w.x !== s.win.x || w.y !== s.win.y) {
        const frames = Math.max(1, (now - s.lastAt) / 16.67);
        // smooth the velocity so mouse jitter doesn't count as shaking
        const rawVx = (w.x - s.win.x) / frames;
        const rawVy = (w.y - s.win.y) / frames;
        jolt(s, s.vx * 0.4 + rawVx * 0.6, s.vy * 0.4 + rawVy * 0.6);
      }
      s.win = w;
      s.lastAt = now;
    }

    // closed or minimized windows — their snow falls
    for (const [id, s] of surfaces) {
      if (seen.has(id)) continue;
      shed(s, 1, 0, 0);
      surfaces.delete(id);
    }

    // work out which parts are hidden under windows above
    list.forEach((w, idx) => {
      const s = surfaces.get(w.id);
      if (!s) return;
      let segs: [number, number][] = [[0, w.w]];
      for (let j = 0; j < idx && segs.length; j++) {
        const o = list[j]!;
        if (o.y < w.y && o.y + o.h > w.y - SURFACE_MAX * 0.5) segs = subtract(segs, o.x - w.x, o.x + o.w - w.x);
      }
      s.exposed = segs;
    });
  }

  const exposedAt = (s: Surface, lx: number) => s.exposed.some(([a, b]) => lx >= a && lx <= b);

  /** Which window's snow surface the segment y0 → y1 at x crosses, if any */
  function surfaceHit(x: number, y0: number, y1: number) {
    for (const s of surfaces.values()) {
      const lx = x - s.win.x;
      if (lx < 0 || lx > s.win.w || !exposedAt(s, lx)) continue;
      const top = s.win.y + cornerDrop(lx, s.win.w) - s.drift.heightAt(lx);
      if (y0 <= top && y1 >= top) return s;
    }
    return null;
  }

  /** Did a flake land on a window? If so, adds it and returns true */
  function catchFlake(x: number, y0: number, y1: number, amount: number) {
    const s = surfaceHit(x, y0, y1);
    if (!s) return false;
    if (amount > 0) s.drift.add(x - s.win.x, amount * SURFACE_GAIN);
    return true;
  }

  /** A clump hits the ground and breaks into a few crumbs */
  function crumble(c: Clump, groundY: number) {
    const n = 3 + Math.floor(c.r / 2.5);
    for (let k = 0; k < n; k++) {
      clumps.push({
        x: c.x + (Math.random() - 0.5) * c.r,
        y: groundY - 1,
        vx: c.vx * 0.3 + (Math.random() - 0.5) * 3,
        vy: -1 - Math.random() * 2.2,
        r: Math.max(1.2, c.r * (0.25 + Math.random() * 0.2)),
        area: c.area / n,
        rot: Math.random() * Math.PI * 2,
        crumb: true,
      });
    }
  }

  /** `snowing`: snow keeps slowly building up on windows (only in winter) */
  function update(dt: number, now = performance.now(), snowing = true) {
    for (const s of surfaces.values()) {
      // the window stopped suddenly — if it was moving fast, the snow keeps going
      if ((s.vx || s.vy) && now - s.lastAt > STOP_AFTER_MS) jolt(s, 0, 0);
      s.drift.update(dt, snowing);
    }

    for (let i = clumps.length - 1; i >= 0; i--) {
      const c = clumps[i]!;
      const y0 = c.y;
      c.vy += GRAVITY * dt;
      c.vx *= Math.pow(0.985, dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vx * 0.05 * dt;

      const s = c.vy > 0 ? surfaceHit(c.x, y0, c.y) : null;
      const ground = hooks.groundAt(c.x);
      if (s) {
        s.drift.add(c.x - s.win.x, c.area / SNOW_UNIT_AREA);
        clumps.splice(i, 1);
      } else if (c.y >= ground && c.vy > 0) {
        clumps.splice(i, 1);
        if (!c.crumb && c.r > 3) crumble(c, ground);
        else hooks.landOnGround(c.x, c.area);
      } else if (c.y > 1e5 || Math.abs(c.x) > 1e5) {
        clumps.splice(i, 1);
      }
    }
  }

  /** The clearing wind reached x */
  function blowUntil(x: number, dt: number) {
    for (const s of surfaces.values()) s.drift.blowUntil(x - s.win.x, dt);
  }

  /** Snow on a window: its base follows the rounded corners, thin spots are skipped */
  function drawSurface(ctx: CanvasRenderingContext2D, s: Surface, ox: number, oy: number) {
    const cols = s.drift.columns;
    const w = s.win.w;
    const xAt = (i: number) => Math.min(w, i * DRIFT_STEP);
    const base = (i: number) => oy + cornerDrop(xAt(i), w) + 0.5;
    const top = (i: number) => base(i) - cols[i]!;

    // draw only continuous runs where the snow is thick enough
    let i = 0;
    while (i < cols.length) {
      if (cols[i]! < MIN_VISIBLE) {
        i++;
        continue;
      }
      const from = Math.max(0, i - 1);
      while (i < cols.length && cols[i]! >= MIN_VISIBLE) i++;
      const to = Math.min(cols.length - 1, i);

      ctx.beginPath();
      ctx.moveTo(ox + xAt(from), base(from));
      for (let k = from; k <= to; k++) {
        const h = k === from || k === to ? Math.min(cols[k]!, 0.5) : cols[k]!;
        ctx.lineTo(ox + xAt(k), base(k) - h);
      }
      for (let k = to; k >= from; k--) ctx.lineTo(ox + xAt(k), base(k));
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // outline only along the top — no line across the window itself
      ctx.beginPath();
      for (let k = from; k <= to; k++) ctx.lineTo(ox + xAt(k), k === from || k === to ? base(k) : top(k));
      ctx.strokeStyle = "rgba(120, 140, 170, 0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function draw(ctx: CanvasRenderingContext2D, opacity: number, now = performance.now()) {
    ctx.globalAlpha = opacity;
    ctx.lineJoin = "round";
    for (const s of surfaces.values()) {
      const { x, y } = posOf(s, now);
      for (const [a, b] of s.exposed) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + a, y - SURFACE_MAX - 4, b - a, SURFACE_MAX + CORNER_R + 4);
        ctx.clip();
        drawSurface(ctx, s, x, y);
        ctx.restore();
      }
    }

    // flying clumps: irregular white lumps with a slightly shaded underside
    for (const c of clumps) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.beginPath();
      ctx.arc(0, 0, c.r, 0, Math.PI * 2);
      if (!c.crumb) {
        ctx.moveTo(c.r * 1.2, -c.r * 0.35);
        ctx.arc(c.r * 0.55, -c.r * 0.35, c.r * 0.65, 0, Math.PI * 2);
        ctx.moveTo(-c.r * 0.05, c.r * 0.3);
        ctx.arc(-c.r * 0.5, c.r * 0.3, c.r * 0.45, 0, Math.PI * 2);
      }
      ctx.strokeStyle = "rgba(120, 140, 170, 0.55)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      if (c.r > 4) {
        ctx.beginPath();
        ctx.arc(c.r * 0.15, c.r * 0.2, c.r * 0.75, 0.2, Math.PI - 0.2);
        ctx.strokeStyle = "rgba(200, 214, 235, 0.9)";
        ctx.lineWidth = c.r * 0.3;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  return { setWindows, catchFlake, update, blowUntil, draw };
}
