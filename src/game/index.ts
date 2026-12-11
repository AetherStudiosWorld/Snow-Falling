// Snowball rolling and snowman building.
//
// - Press on the ground snow and drag left/right: the ball grows from the snow it picks up.
// - Drag a ball upward to lift it; drop it on a bigger ball to stack it.
// - Three stacked balls come alive as a snowman.
// - Click a snowman to make it hop, drag it to take its head back, double-click to scatter it.
// - Balls dropped from high up or thrown shatter into crumbs that sink into the snow.
import { drawBall, drawSnowmanParts, hopOffset } from "./draw.ts";
import { createFragments } from "./fragments.ts";
import { clamp, rnd } from "./math.ts";
import { createParticles } from "./particles.ts";
import {
  GRAVITY,
  MAX_R,
  MIN_R,
  ROLL_GAIN,
  SHATTER_ON_BALL_V,
  SHATTER_V,
  SIT,
  type Ball,
  type Snowman,
  type Spot,
  type World,
} from "./types.ts";

export type { World } from "./types.ts";

const MAX_BALLS = 24;
const DOUBLE_CLICK_MS = 350;
/** Pressing within this distance of the ground starts a new ball */
const GROUND_REACH = 90;
/** How fast taken-apart decorations fade (per frame at 60 fps) */
const VANISH_SPEED = 0.07;

type Drag =
  | { mode: "roll"; ball: Ball; lastX: number; startY: number }
  | {
      mode: "carry";
      ball: Ball;
      offX: number;
      offY: number;
      lastX: number;
      lastY: number;
      /** Pointer velocity, used for throwing */
      vx: number;
      vy: number;
      lastMove: number;
    }
  /** Snowman pressed: dragging takes its head, releasing makes it hop */
  | { mode: "pending"; ball: Ball; sx: number; sy: number };

export function createSnowmanGame(ctx: CanvasRenderingContext2D, world: World) {
  const balls: Ball[] = [];
  const snowmen: Snowman[] = [];
  /** Taken-apart snowmen whose decorations are fading out */
  const vanishing: Snowman[] = [];
  const fx = createParticles(ctx);
  const fragments = createFragments(world, fx);
  let shake = 0;

  // ---------- Balls ----------
  function makeBall(x: number, r: number): Ball {
    const spots: Spot[] = [];
    const spot = (kind: Spot["kind"], s: number) =>
      spots.push({ a: Math.random() * Math.PI * 2, d: Math.sqrt(Math.random()) * 0.92, s, kind });
    for (let i = 0; i < 9; i++) spot("lump", rnd(0.05, 0.12));
    for (let i = 0; i < 34; i++) spot("pit", rnd(0.012, 0.034));
    for (let i = 0; i < 26; i++) spot("glint", rnd(0.008, 0.022));
    const edge: number[] = [];
    for (let i = 0; i < 28; i++) edge.push(rnd(0.965, 1.015));
    return {
      x,
      y: world.groundAt(x) - r,
      r,
      vx: 0,
      vy: 0,
      angle: 0,
      tilt: 0,
      state: "ground",
      below: null,
      above: null,
      squash: 0,
      edge,
      pop: 0,
      spots,
      snowman: null,
    };
  }

  /** Flattens a little on impact and recovers slowly — no rubbery wobble */
  function thud(b: Ball, amount = 1) {
    b.squash = Math.min(0.08, b.squash + 0.03 * amount);
  }

  function stackOf(b: Ball) {
    let base = b;
    while (base.below) base = base.below;
    let size = 1;
    for (let cur = base; cur.above; cur = cur.above) size++;
    return { base, size };
  }

  function hitTest(x: number, y: number): Ball | null {
    // topmost drawn ball first
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]!;
      if ((x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r + 6) ** 2) return b;
    }
    return null;
  }

  function removeBall(b: Ball) {
    const i = balls.indexOf(b);
    if (i >= 0) balls.splice(i, 1);
    if (b.below) b.below.above = null;
    if (b.above) {
      b.above.below = null;
      b.above.state = "falling";
    }
    b.below = b.above = null;
  }

  function bringToFront(b: Ball) {
    balls.splice(balls.indexOf(b), 1);
    balls.push(b);
  }

  /** The ball bursts into tiny crumbs */
  function shatter(b: Ball, impact: number, quiet = false) {
    if (b.snowman) dismantle(b.snowman);
    const { x, y, r } = b;
    removeBall(b);
    fragments.burstBall(x, y, r, impact);
    fx.puff(x, y + r * 0.5, Math.round(14 + r * 0.45), 2.4, 3 + r * 0.04);
    if (quiet) return;
    fx.sparkles(x, y, 8, r);
    shake = Math.max(shake, Math.min(12, 1.5 + r * 0.07 + impact * 0.25));
  }

  /** Shatters a plain ball, or every ball of a snowman */
  function shatterAll(b: Ball, impact: number, quiet = false) {
    const s = b.snowman;
    if (!s) {
      shatter(b, impact, quiet);
      return;
    }
    dismantle(s);
    for (const part of [s.head, s.mid, s.base]) if (balls.includes(part)) shatter(part, impact, quiet);
  }

  // ---------- Snowman ----------
  function checkSnowman(top: Ball) {
    const { base, size } = stackOf(top);
    if (size !== 3 || base.snowman) return;
    const mid = base.above!;
    const head = mid.above!;
    const s: Snowman = {
      base,
      mid,
      head,
      t: 0,
      nextBlink: 3,
      blink: 0,
      nextWave: 4.5,
      wave: 0,
      hop: 0,
      lookX: 0,
      lookY: 0,
      vanish: 0,
    };
    base.snowman = mid.snowman = head.snowman = s;
    snowmen.push(s);
    fx.sparkles(head.x, head.y, 28, head.r);
  }

  /** The snowman becomes three plain balls again; its decorations simply fade away */
  function dismantle(s: Snowman) {
    const i = snowmen.indexOf(s);
    if (i < 0) return; // already taken apart
    for (const b of [s.base, s.mid, s.head]) b.snowman = null;
    snowmen.splice(i, 1);
    s.vanish = 0.001;
    vanishing.push(s);
    thud(s.base, 0.8);
  }

  function updateSnowman(s: Snowman, dt: number) {
    const sec = dt / 60;
    s.t += sec;

    if (s.t > s.nextBlink) {
      s.blink = 1;
      s.nextBlink = s.t + rnd(2.5, 5.5);
    }
    s.blink = Math.max(0, s.blink - sec * 7);

    if (s.t > s.nextWave) {
      s.wave = 1;
      s.nextWave = s.t + rnd(6, 12);
    }
    s.wave = Math.max(0, s.wave - sec * 0.6);

    // eyes and nose follow the cursor
    const lx = clamp((pointer.x - s.head.x) / 260, -1, 1);
    const ly = clamp((pointer.y - s.head.y) / 260, -1, 1);
    s.lookX += (lx - s.lookX) * Math.min(1, 0.08 * dt);
    s.lookY += (ly - s.lookY) * Math.min(1, 0.08 * dt);

    if (s.hop > 0) {
      s.hop = Math.max(0, s.hop - sec * 1.8);
      if (s.hop === 0) {
        thud(s.base, 1.3);
        fx.puff(s.base.x, s.base.y + s.base.r, 12, 1.8);
      }
    }
  }

  // ---------- Pointer ----------
  let drag: Drag | null = null;
  let pointer = { x: 0, y: 0 };
  let lastClick = { t: 0, ball: null as Ball | null };

  function onDown(x: number, y: number) {
    pointer = { x, y };
    const hit = hitTest(x, y);
    const now = performance.now();

    // double click scatters the ball (or the whole snowman)
    if (hit && lastClick.ball === hit && now - lastClick.t < DOUBLE_CLICK_MS) {
      shatterAll(hit, 7);
      lastClick = { t: 0, ball: null };
      drag = null;
      return;
    }
    lastClick = { t: now, ball: hit };

    if (hit?.snowman) {
      drag = { mode: "pending", ball: hit, sx: x, sy: y };
    } else if (hit) {
      if (hit.above) return; // only the top ball of a stack can be picked up
      if (hit.below) {
        hit.below.above = null;
        hit.below = null;
        startCarry(hit, x, y);
      } else {
        // a ball on the ground: roll it, or lift it when dragged upward
        hit.state = "rolling";
        drag = { mode: "roll", ball: hit, lastX: x, startY: y };
      }
    } else if (y > world.groundAt(x) - GROUND_REACH && balls.length < MAX_BALLS) {
      const b = makeBall(clamp(x, MIN_R, world.width() - MIN_R), MIN_R);
      b.state = "rolling";
      balls.push(b);
      fx.puff(b.x, world.groundAt(b.x), 8);
      drag = { mode: "roll", ball: b, lastX: x, startY: y };
    } else {
      fx.sparkles(x, y, 6, 6);
    }
  }

  function startCarry(b: Ball, x: number, y: number) {
    b.state = "carried";
    b.vx = b.vy = 0;
    drag = { mode: "carry", ball: b, offX: b.x - x, offY: b.y - y, lastX: x, lastY: y, vx: 0, vy: 0, lastMove: performance.now() };
    bringToFront(b);
  }

  function roll(b: Ball, dx: number) {
    const nx = clamp(b.x + dx, b.r, world.width() - b.r);
    const moved = nx - b.x;
    b.x = nx;
    const dist = Math.abs(moved);
    if (dist === 0) return;
    b.angle += moved / b.r;

    // the ball only grows from snow actually taken off the ground
    const taken = world.dig(b.x, dist * 0.22, Math.max(6, b.r * 0.7));
    b.r = Math.min(MAX_R, b.r + (taken * ROLL_GAIN) / (2 * Math.PI * b.r));

    // snow sprays out behind a growing ball
    if (taken > 0 && Math.random() < Math.min(1, dist * 0.15)) {
      const dir = Math.sign(moved);
      const back = b.x - dir * b.r * 0.8;
      fx.flake(back, world.groundAt(back) - 2, -dir * rnd(0.5, 2), rnd(-2.3, -0.5), rnd(1.5, 4), rnd(25, 45));
    }
  }

  function onMove(x: number, y: number) {
    pointer = { x, y };
    if (!drag) return;
    const b = drag.ball;

    switch (drag.mode) {
      case "pending": {
        if (Math.hypot(x - drag.sx, y - drag.sy) < 10) return;
        const s = b.snowman;
        drag = null;
        if (!s) return;
        // take the snow back: the head goes to the hand, decorations fade away
        dismantle(s);
        if (s.head.below) s.head.below.above = null;
        s.head.below = null;
        startCarry(s.head, x, y);
        return;
      }
      case "roll": {
        if (drag.startY - y > 40 + b.r * 0.4) {
          startCarry(b, x, y);
          return;
        }
        roll(b, x - drag.lastX);
        drag.lastX = x;
        return;
      }
      case "carry": {
        const now = performance.now();
        const frames = Math.max(0.5, (now - drag.lastMove) / 16.67);
        const dx = x - drag.lastX;
        drag.vx = drag.vx * 0.4 + (dx / frames) * 0.6;
        drag.vy = drag.vy * 0.4 + ((y - drag.lastY) / frames) * 0.6;
        drag.lastX = x;
        drag.lastY = y;
        drag.lastMove = now;
        b.vx = dx;
      }
    }
  }

  function onUp() {
    if (!drag) return;
    const b = drag.ball;
    switch (drag.mode) {
      case "pending": {
        // a plain click makes the snowman hop
        const s = b.snowman;
        if (s && s.hop <= 0) {
          s.hop = 1;
          fx.sparkles(s.head.x, s.head.y - s.head.r, 10, 20);
        }
        break;
      }
      case "roll":
        b.state = "ground";
        thud(b, 0.5);
        break;
      case "carry": {
        // released: keeps the pointer's velocity (a throw)
        const still = performance.now() - drag.lastMove > 90;
        b.state = "falling";
        b.vx = still ? 0 : clamp(drag.vx, -24, 24);
        b.vy = still ? 0 : clamp(drag.vy, -24, 24);
      }
    }
    drag = null;
  }

  // ---------- Physics ----------
  /** A ball below a falling ball that it could land on */
  function landingBase(b: Ball, prevY: number): Ball | null {
    for (const o of balls) {
      if (o === b || o.above || o.state === "carried" || o.state === "falling") continue;
      if (Math.abs(o.x - b.x) > o.r * 0.9) continue;
      const restY = o.y - (o.r + b.r) * SIT;
      if (b.y >= restY && prevY <= restY + 4) return o;
    }
    return null;
  }

  function updateFalling(b: Ball, dt: number) {
    const W = world.width();
    const prevY = b.y;
    b.vy += GRAVITY * dt;
    b.y += b.vy * dt;
    b.x += b.vx * dt;
    // hits the screen edge and barely bounces back
    if (b.x < b.r || b.x > W - b.r) {
      b.x = clamp(b.x, b.r, W - b.r);
      if (Math.abs(b.vx) > 6) {
        fx.puff(b.x + (b.x < W / 2 ? -b.r : b.r), b.y, 6, 1.2);
        thud(b, 0.8);
      }
      b.vx = -b.vx * 0.15;
    }
    // don't fly off the top of the screen
    if (b.y < b.r) {
      b.y = b.r;
      b.vy = Math.abs(b.vy) * 0.3;
    }
    b.vx *= 0.995;
    b.tilt *= 0.95;

    const base = landingBase(b, prevY);
    if (base) {
      if (b.vy > SHATTER_ON_BALL_V) {
        thud(base, 1.5);
        shatter(b, b.vy);
      } else if (b.r <= base.r * 1.08 && stackOf(base).size < 3 && !base.snowman) {
        // settles on top
        b.state = "stacked";
        b.below = base;
        base.above = b;
        b.vx = b.vy = 0;
        thud(b, 1.2);
        thud(base, 0.6);
        fx.puff(b.x, b.y + b.r * 0.8, 10, 1.6);
        checkSnowman(b);
      } else {
        // too big or no room — slides off
        b.y = base.y - (base.r + b.r) * SIT;
        b.vy = 0;
        b.vx = (b.x >= base.x ? 1 : -1) * 2.5;
        fx.puff(b.x, b.y + b.r * 0.8, 5, 1);
      }
      return;
    }

    const gy = world.groundAt(b.x) - b.r;
    if (b.y < gy) return;
    b.y = gy;
    if (b.vy > SHATTER_V) {
      shatter(b, b.vy);
      return;
    }
    // snow doesn't bounce: it lands with a thud and a puff
    if (b.vy > 3) {
      fx.puff(b.x, gy + b.r, Math.round(4 + b.vy * 1.2), 1.4);
      thud(b, Math.min(2, b.vy * 0.15));
      world.dig(b.x, Math.min(3, b.vy * 0.15), b.r * 0.6);
    }
    b.vy = 0;
    b.vx *= 0.3;
    b.state = "ground";
  }

  function updateBall(b: Ball, dt: number) {
    b.pop = Math.min(1, b.pop + 0.08 * dt);
    b.squash *= Math.pow(0.93, dt);

    switch (b.state) {
      case "ground":
      case "rolling":
        b.y += (world.groundAt(b.x) - b.r - b.y) * 0.3 * dt;
        b.tilt *= 0.9;
        break;
      case "carried": {
        if (drag?.mode !== "carry") break;
        const tx = clamp(pointer.x + drag.offX, b.r, world.width() - b.r);
        const ty = Math.min(pointer.y + drag.offY, world.groundAt(tx) - b.r);
        b.x += (tx - b.x) * 0.35 * dt;
        b.y += (ty - b.y) * 0.35 * dt;
        b.tilt += (clamp(b.vx * 0.04, -0.5, 0.5) - b.tilt) * 0.15 * dt;
        b.vx *= 0.8;
        break;
      }
      case "falling":
        updateFalling(b, dt);
        break;
      case "stacked": {
        const o = b.below;
        if (!o) {
          b.state = "falling";
          break;
        }
        b.x += (o.x - b.x) * 0.4 * dt;
        b.y = o.y - (o.r + b.r) * SIT;
      }
    }
  }

  function update(dt: number) {
    for (const b of [...balls]) {
      if (balls.includes(b)) updateBall(b, dt); // skip balls shattered earlier this frame
    }
    for (const s of snowmen) updateSnowman(s, dt);
    for (let i = vanishing.length - 1; i >= 0; i--) {
      const s = vanishing[i]!;
      s.vanish += VANISH_SPEED * dt;
      if (s.vanish >= 1) vanishing.splice(i, 1);
    }
    fragments.update(dt);
    fx.update(dt);
    shake = shake * Math.pow(0.86, dt);
    if (shake < 0.2) shake = 0;
  }

  function draw() {
    for (const b of balls) drawBall(ctx, b, hopOffset(b.snowman));
    for (const s of snowmen) drawSnowmanParts(ctx, s);
    for (const s of vanishing) drawSnowmanParts(ctx, s);
    fragments.draw(ctx);
    fx.draw();
  }

  // ---------- Clearing ----------
  /** The clearing wind reached x: everything in its path scatters */
  function sweepTo(x: number, wind: number) {
    for (const b of [...balls]) {
      if (balls.includes(b) && b.x - b.r * 0.5 <= x) shatterAll(b, 4, true);
    }
    fragments.blowAway(x, wind);
  }

  /** Snow blown up along the front of the clearing wind */
  function windPuff(x: number, y: number, wind: number) {
    fx.flake(x + rnd(-5, 5), y - Math.random() * 6, wind * rnd(0.6, 1.5), rnd(-3.3, -0.8), rnd(1.5, 4.5), rnd(35, 70));
    if (Math.random() < 0.15) fx.sparkle(x, y - Math.random() * 20, wind * rnd(0.5, 1.5), rnd(-2, -0.5));
  }

  return {
    update,
    draw,
    onDown,
    onMove,
    onUp,
    sweepTo,
    windPuff,
    /** Releases whatever is being dragged (e.g. when clearing starts) */
    cancelDrag: onUp,

    /** Cursor style for what's under the pointer */
    cursorAt(x: number, y: number): string {
      if (drag) return drag.mode === "roll" ? "ew-resize" : "grabbing";
      if (hitTest(x, y)) return "grab";
      return y > world.groundAt(x) - GROUND_REACH ? "ew-resize" : "default";
    },

    /** Keeps balls on screen after a resize */
    resize() {
      for (const b of balls) {
        b.x = clamp(b.x, b.r, world.width() - b.r);
        if (b.state === "ground") b.y = world.groundAt(b.x) - b.r;
      }
    },

    /** Screen shake after a heavy impact */
    shakeOffset() {
      if (shake <= 0) return { x: 0, y: 0 };
      return { x: rnd(-0.5, 0.5) * shake, y: rnd(-0.5, 0.5) * shake };
    },

    /** True when the game needs real pointer events here: over a ball, or mid-drag */
    get dragging() {
      return drag !== null;
    },
    wantsPointer(x: number, y: number) {
      return drag !== null || hitTest(x, y) !== null;
    },

    /** Lets the snowman's eyes follow the cursor even when not in play mode */
    setPointer(x: number, y: number) {
      if (!drag) pointer = { x, y };
    },
  };
}
