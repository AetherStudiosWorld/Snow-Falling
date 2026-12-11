// Spring, summer and autumn: what falls, floats and flies in each, and what gathers on the ground.
// - Spring: cherry blossom petals and whole blossoms, butterflies, fresh grass with small flowers.
// - Summer: drifting dandelion seeds, glowing motes of light, more butterflies, tall grass with daisies.
// - Autumn: maple, oak and birch leaves tumbling down and piling up; the cursor kicks them up.
// Winter is the snow engine itself (snow.ts); here it simply means "nothing".
import {
  createBlossomSprite,
  createGlowSprite,
  createLeafSprite,
  createPetalSprite,
  createSeedSprite,
  LEAF_SHAPES,
  type SeasonSprite,
} from "./sprites.ts";

export type Season = "winter" | "spring" | "summer" | "autumn";
export const SEASONS: Season[] = ["winter", "spring", "summer", "autumn"];

type Kind = "petal" | "blossom" | "leaf" | "seed" | "mote";

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Depth: 0 = far, 1 = close */
  z: number;
  rot: number;
  spin: number;
  /** 3D tumble: the sprite is squashed by |cos(flip)| */
  flip: number;
  flipSpeed: number;
  phase: number;
  sprite: SeasonSprite;
  alpha: number;
  /** Fading in (new) or out (its season is over) */
  fade: number;
  leaving: boolean;
}

/** A leaf or petal lying on the ground */
interface Resting {
  x: number;
  y: number;
  rot: number;
  squash: number;
  sprite: SeasonSprite;
  kind: Kind;
}

interface Butterfly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  retarget: number;
  flap: number;
  size: number;
  colors: [string, string];
  fade: number;
  leaving: boolean;
}

interface Blade {
  x: number;
  h: number;
  lean: number;
  phase: number;
  shade: number;
  flower: number;
}

/** How many of each are in the air at full quality on a 1920×1080 screen */
const TARGETS: Record<Season, Partial<Record<Kind | "butterfly", number>>> = {
  winter: {},
  spring: { petal: 120, blossom: 10, butterfly: 4 },
  summer: { seed: 42, mote: 55, butterfly: 6 },
  autumn: { leaf: 95 },
};
/** Most leaves / petals lying on the ground before the oldest ones go */
const MAX_RESTING = 320;
/** Height of the strip at the bottom where things rest (px) */
const GROUND_STRIP = 90;
const KICK_RADIUS = 46;

const BUTTERFLY_COLORS: [string, string][] = [
  ["#ffe066", "#f08c00"],
  ["#a5d8ff", "#1c7ed6"],
  ["#ffffff", "#adb5bd"],
  ["#ffa8a8", "#e03131"],
  ["#d0bfff", "#7048e8"],
];

/** Grass colour per season: [base, tip] in RGB */
const GRASS: Record<Season, [number[], number[]]> = {
  winter: [
    [90, 120, 70],
    [140, 160, 110],
  ],
  spring: [
    [74, 150, 52],
    [150, 214, 96],
  ],
  summer: [
    [46, 120, 36],
    [112, 178, 58],
  ],
  autumn: [
    [128, 110, 52],
    [196, 170, 92],
  ],
};
/** Grass height per season (0 = gone) */
const GRASS_HEIGHT: Record<Season, number> = { winter: 0, spring: 0.85, summer: 1.15, autumn: 0.55 };

type Noise = (x: number, y: number) => number;
interface Mouse {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function createSeasonFx(noise: Noise) {
  const rand = Math.random;
  let W = 0;
  let H = 0;
  let dpr = 0;
  let season: Season = "winter";
  let quality = 1;

  // ---------- Sprites ----------
  let petals: SeasonSprite[] = [];
  let blossoms: SeasonSprite[] = [];
  let leaves: SeasonSprite[] = [];
  let seeds: SeasonSprite[] = [];
  let motes: SeasonSprite[] = [];

  function buildSprites() {
    petals = [];
    for (let i = 0; i < 16; i++) petals.push(createPetalSprite(9 + (i % 8) * 1.4, i, dpr));
    blossoms = [0, 1, 2, 3].map((i) => createBlossomSprite(10 + i * 1.6, i, dpr));
    leaves = [];
    for (let i = 0; i < 24; i++) leaves.push(createLeafSprite(LEAF_SHAPES[i % LEAF_SHAPES.length]!, 11 + (i % 6) * 2.2, i, dpr));
    seeds = [0, 1, 2].map((i) => createSeedSprite(11 + i * 3, dpr));
    motes = [
      createGlowSprite(6, "rgba(255, 244, 200, 1)", dpr),
      createGlowSprite(9, "rgba(255, 236, 170, 1)", dpr),
      createGlowSprite(5, "rgba(255, 255, 235, 1)", dpr),
    ];
  }

  // ---------- Particles ----------
  const particles: Particle[] = [];
  const butterflies: Butterfly[] = [];
  const resting: Resting[] = [];
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]!;

  function spritesFor(kind: Kind) {
    switch (kind) {
      case "petal":
        return petals;
      case "blossom":
        return blossoms;
      case "leaf":
        return leaves;
      case "seed":
        return seeds;
      case "mote":
        return motes;
    }
  }

  function spawn(kind: Kind) {
    const z = rand();
    const floating = kind === "seed" || kind === "mote";
    particles.push({
      kind,
      x: rand() * W,
      // falling things start above the screen; floating ones appear anywhere and fade in
      y: floating ? rand() * H * 0.9 : -20 - rand() * 60,
      vx: 0,
      vy: 0,
      z,
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.04,
      flip: rand() * Math.PI * 2,
      flipSpeed: 0.03 + rand() * 0.05,
      phase: rand() * Math.PI * 2,
      sprite: pick(spritesFor(kind)),
      alpha: kind === "mote" ? 0.8 : 0.82 + z * 0.18,
      fade: floating ? 0 : 1,
      leaving: false,
    });
  }

  function spawnButterfly() {
    const fromLeft = rand() < 0.5;
    butterflies.push({
      x: fromLeft ? -30 : W + 30,
      y: H * (0.2 + rand() * 0.5),
      vx: 0,
      vy: 0,
      tx: W * (0.1 + rand() * 0.8),
      ty: H * (0.15 + rand() * 0.6),
      retarget: 2 + rand() * 3,
      flap: rand() * 10,
      size: 9 + rand() * 6,
      colors: pick(BUTTERFLY_COLORS),
      fade: 1,
      leaving: false,
    });
  }

  /** Scale on 1920×1080 so smaller screens aren't crowded */
  const target = (key: Kind | "butterfly") => {
    const base = TARGETS[season][key] ?? 0;
    const area = Math.min(1.4, (W * H) / (1920 * 1080));
    return Math.round(base * (key === "butterfly" ? 1 : area * quality));
  };

  /** Top up whatever the current season needs, a few per frame so they arrive gradually */
  function replenish() {
    const counts: Record<string, number> = {};
    for (const p of particles) if (!p.leaving) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    for (const kind of ["petal", "blossom", "leaf", "seed", "mote"] as Kind[]) {
      const need = target(kind) - (counts[kind] ?? 0);
      for (let i = 0; i < Math.min(need, 2); i++) if (rand() < 0.5) spawn(kind);
    }
    const flying = butterflies.filter((b) => !b.leaving).length;
    if (flying < target("butterfly") && rand() < 0.005) spawnButterfly();
  }

  // ---------- Ground: leaves and petals lying there, cached in an offscreen strip ----------
  const cache = document.createElement("canvas");
  const cacheCtx = cache.getContext("2d")!;
  let cacheDirty = true;

  function rest(p: Particle) {
    resting.push({
      x: p.x,
      y: H - 2 - rand() * 7 - p.sprite.size * 0.12,
      rot: p.rot,
      squash: 0.35 + rand() * 0.35,
      sprite: p.sprite,
      kind: p.kind,
    });
    if (resting.length > MAX_RESTING) resting.splice(0, resting.length - MAX_RESTING);
    cacheDirty = true;
  }

  function redrawCache() {
    cacheDirty = false;
    cacheCtx.setTransform(1, 0, 0, 1, 0, 0);
    cacheCtx.clearRect(0, 0, cache.width, cache.height);
    cacheCtx.setTransform(dpr, 0, 0, dpr, 0, -(H - GROUND_STRIP) * dpr);
    for (const r of resting) {
      const s = r.sprite.size;
      cacheCtx.save();
      cacheCtx.translate(r.x, r.y);
      cacheCtx.rotate(r.rot);
      cacheCtx.scale(1, r.squash);
      cacheCtx.drawImage(r.sprite.img, -s / 2, -s / 2, s, s);
      cacheCtx.restore();
    }
  }

  /** Anything lying there flies up again (kicked by the cursor or blown away) */
  function launch(r: Resting, vx: number, vy: number, leaving: boolean) {
    particles.push({
      kind: r.kind,
      x: r.x,
      y: r.y - 4,
      vx,
      vy,
      z: 0.6 + rand() * 0.4,
      rot: r.rot,
      spin: (rand() - 0.5) * 0.2,
      flip: rand() * Math.PI,
      flipSpeed: 0.08 + rand() * 0.08,
      phase: rand() * Math.PI * 2,
      sprite: r.sprite,
      alpha: 1,
      fade: 1,
      leaving,
    });
  }

  function kick(mouse: Mouse) {
    const speed = Math.hypot(mouse.vx, mouse.vy);
    if (speed < 3 || mouse.y < H - GROUND_STRIP) return;
    for (let i = resting.length - 1; i >= 0; i--) {
      const r = resting[i]!;
      const d = Math.hypot(r.x - mouse.x, r.y - mouse.y);
      if (d > KICK_RADIUS) continue;
      const k = 1 - d / KICK_RADIUS;
      launch(r, mouse.vx * 0.35 * k + (rand() - 0.5) * 2, -(2 + rand() * 3) * (0.5 + k), false);
      resting.splice(i, 1);
      cacheDirty = true;
    }
  }

  // ---------- Grass ----------
  let blades: Blade[] = [];
  let grassHeight = 0;
  const grassBase = GRASS.winter[0].slice();
  const grassTip = GRASS.winter[1].slice();

  function buildGrass() {
    blades = [];
    for (let x = 0; x < W; x += 3 + rand() * 3) {
      blades.push({
        x,
        h: 10 + rand() * 16,
        lean: (rand() - 0.5) * 0.5,
        phase: rand() * Math.PI * 2,
        shade: rand(),
        flower: rand() < 0.035 ? 1 + Math.floor(rand() * 3) : 0,
      });
    }
  }

  function drawGrass(ctx: CanvasRenderingContext2D, time: number, gust: number, mouse: Mouse) {
    if (grassHeight < 0.02) return;
    const base = grassBase;
    const tip = grassTip;
    const rgb = (c: number[], k: number) => `rgb(${(c[0]! * k) | 0}, ${(c[1]! * k) | 0}, ${(c[2]! * k) | 0})`;
    const nearMouse = mouse.y > H - 60;
    const flowers: [number, number, number][] = [];

    // three shades, one path each: cheap even with a thousand blades
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (const b of blades) {
        if (Math.floor(b.shade * 3) !== band) continue;
        const h = b.h * grassHeight;
        let bend = b.lean + Math.sin(time * 0.04 + b.phase + b.x * 0.01) * 0.12 + gust * 0.12;
        if (nearMouse) {
          const d = b.x - mouse.x;
          if (Math.abs(d) < 50) bend += Math.sign(d) * (1 - Math.abs(d) / 50) * 0.9;
        }
        const tx = b.x + bend * h;
        const ty = H - h * (1 - Math.abs(bend) * 0.25);
        ctx.moveTo(b.x - 1.6, H);
        ctx.quadraticCurveTo(b.x + bend * h * 0.3, H - h * 0.55, tx, ty);
        ctx.quadraticCurveTo(b.x + bend * h * 0.3 + 0.8, H - h * 0.5, b.x + 1.6, H);
        if (b.flower && season !== "autumn") flowers.push([tx, ty, b.flower]);
      }
      const k = 0.8 + band * 0.12;
      const g = ctx.createLinearGradient(0, H, 0, H - 28 * grassHeight);
      g.addColorStop(0, rgb(base, k));
      g.addColorStop(1, rgb(tip, k));
      ctx.fillStyle = g;
      ctx.fill();
    }

    // small flowers on a few blades: daisies in summer, mixed colours in spring
    const r = 2.6 * Math.min(1, grassHeight);
    for (const [x, y, f] of flowers) {
      const petal = season === "summer" ? "#ffffff" : f === 1 ? "#fff3bf" : f === 2 ? "#ffc9de" : "#d0bfff";
      ctx.fillStyle = petal;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#f8c537";
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- Update ----------
  function updateParticles(dt: number, time: number, gust: number, mouse: Mouse) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      const depth = 0.4 + p.z * 0.6;
      let tvx: number;
      let tvy: number;
      p.flip += p.flipSpeed * dt;
      p.phase += dt;

      switch (p.kind) {
        case "leaf": {
          // a falling leaf swings like a pendulum and slows at each turn
          const swing = Math.sin(p.phase * 0.035);
          tvx = (gust * 1.1 + swing * 1.5) * depth;
          tvy = (0.85 + p.z * 0.8) * depth * (0.55 + 0.45 * Math.abs(Math.cos(p.phase * 0.035)));
          p.rot += (swing * 0.012 + p.spin) * dt;
          break;
        }
        case "petal":
        case "blossom": {
          const sway = Math.sin(p.phase * 0.03) * 0.5;
          tvx = (gust * 0.9 + sway + 0.25) * depth;
          tvy = (p.kind === "blossom" ? 0.8 : 0.5 + p.z * 0.55) * depth;
          p.rot += p.spin * dt;
          break;
        }
        case "seed": {
          // light enough to rise on warm air now and then
          tvx = (gust * 0.8 + 0.35 + noise(p.x * 0.003, time * 0.002 + p.z * 9) * 0.5) * depth;
          tvy = (0.1 + noise(p.y * 0.003 + 50, time * 0.003 + p.z * 7) * 0.45) * depth;
          p.rot = Math.sin(p.phase * 0.02) * 0.35 + p.vx * 0.15;
          break;
        }
        default: {
          // motes wander slowly in every direction
          tvx = noise(p.x * 0.004, time * 0.004 + p.z * 13) * 0.5 + gust * 0.2;
          tvy = noise(p.y * 0.004 + 99, time * 0.004 + p.z * 5) * 0.45;
        }
      }

      if (p.leaving) tvx += 7;
      const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (d < 110) {
        const k = 1 - d / 110;
        tvx += mouse.vx * 0.12 * k;
        p.vy += mouse.vy * 0.02 * k;
      }
      p.vx += (tvx - p.vx) * 0.05 * dt;
      p.vy += (tvy - p.vy) * 0.05 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // fade in when new, fade out when its season is over
      const mine = (TARGETS[season][p.kind] ?? 0) > 0;
      const floating = p.kind === "seed" || p.kind === "mote";
      if (floating) p.fade = Math.max(0, Math.min(1, p.fade + (mine ? 0.02 : -0.02) * dt));

      if (p.leaving && p.x > W + 40) {
        particles.splice(i, 1);
        continue;
      }
      if (floating) {
        if (p.fade <= 0 && !mine) {
          particles.splice(i, 1);
          continue;
        }
        // wrap around every edge
        if (p.x < -30) p.x += W + 60;
        else if (p.x > W + 30) p.x -= W + 60;
        if (p.y < -30) p.y += H + 60;
        else if (p.y > H + 30) p.y -= H + 60;
        continue;
      }
      if (p.x < -40) p.x += W + 80;
      else if (p.x > W + 40) p.x -= W + 80;
      // landed: it stays on the ground (unless blown away or out of season)
      if (p.y > H - 4 - p.sprite.size * 0.15) {
        if (!p.leaving && mine) rest(p);
        particles.splice(i, 1);
      }
    }
  }

  function updateButterflies(dt: number, time: number, mouse: Mouse) {
    const want = target("butterfly");
    let flying = 0;
    for (let i = butterflies.length - 1; i >= 0; i--) {
      const b = butterflies[i]!;
      if (!b.leaving && ++flying > want) b.leaving = true;
      b.retarget -= dt / 60;
      if (b.retarget <= 0) {
        b.tx = b.leaving ? (b.x < W / 2 ? -80 : W + 80) : W * (0.05 + rand() * 0.9);
        b.ty = H * (0.1 + rand() * 0.65);
        b.retarget = 2 + rand() * 4;
      }
      // flutter toward the target with a bobbing flight
      const dx = b.tx - b.x;
      const dy = b.ty - b.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      let ax = (dx / dist) * 1.6;
      let ay = (dy / dist) * 1.6 + Math.sin(time * 0.2 + b.flap) * 1.2;
      // scared off by the cursor
      const md = Math.hypot(b.x - mouse.x, b.y - mouse.y);
      if (md < 140) {
        const k = (1 - md / 140) * 4;
        ax += ((b.x - mouse.x) / md) * k;
        ay += ((b.y - mouse.y) / md) * k;
      }
      b.vx += (ax - b.vx) * 0.04 * dt;
      b.vy += (ay - b.vy) * 0.04 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.flap += (0.32 + Math.hypot(b.vx, b.vy) * 0.05) * dt;
      if (b.leaving && (b.x < -60 || b.x > W + 60)) butterflies.splice(i, 1);
    }
  }

  // ---------- Draw ----------
  function drawParticles(ctx: CanvasRenderingContext2D) {
    for (const p of particles) {
      const s = p.sprite.size;
      ctx.globalAlpha = p.alpha * p.fade;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.kind === "petal" || p.kind === "leaf" || p.kind === "blossom") {
        // tumbling: seen edge-on part of the time
        const sq = 0.2 + 0.8 * Math.abs(Math.cos(p.flip));
        if (p.kind === "leaf") ctx.scale(1, sq);
        else ctx.scale(sq, 1);
      }
      ctx.drawImage(p.sprite.img, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawButterfly(ctx: CanvasRenderingContext2D, b: Butterfly) {
    const open = 0.15 + 0.85 * Math.abs(Math.sin(b.flap));
    const s = b.size;
    const [light, dark] = b.colors;
    ctx.save();
    ctx.translate(b.x, b.y);
    // tilt with the flight path, face where it's going
    ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)) * 0.35 * (b.vx < 0 ? -1 : 1));
    ctx.scale(b.vx < 0 ? -1 : 1, 1);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * open, 1);
      // forewing and hindwing
      const g = ctx.createLinearGradient(0, 0, s, 0);
      g.addColorStop(0, dark);
      g.addColorStop(0.6, light);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(s * 0.55, -s * 0.28, s * 0.6, s * 0.42, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s * 0.42, s * 0.3, s * 0.42, s * 0.32, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      ctx.beginPath();
      ctx.arc(s * 0.75, -s * 0.35, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // body and antennae
    ctx.fillStyle = "#2b2118";
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.09, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b2118";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.45);
    ctx.quadraticCurveTo(-s * 0.15, -s * 0.8, -s * 0.28, -s * 0.85);
    ctx.moveTo(0, -s * 0.45);
    ctx.quadraticCurveTo(s * 0.15, -s * 0.8, s * 0.28, -s * 0.85);
    ctx.stroke();
    ctx.restore();
  }

  return {
    get season() {
      return season;
    },

    resize(w: number, h: number, newDpr: number) {
      const dprChanged = newDpr !== dpr;
      const heightChanged = h !== H;
      W = w;
      H = h;
      dpr = newDpr;
      if (dprChanged) buildSprites();
      cache.width = Math.ceil(W * dpr);
      cache.height = Math.ceil(GROUND_STRIP * dpr);
      if (heightChanged) resting.length = 0;
      cacheDirty = true;
      buildGrass();
    },

    setSeason(s: Season) {
      if (s === season) return;
      season = s;
      // what lies on the ground blows away; new things arrive on their own
      this.clear();
    },

    setQuality(q: number) {
      quality = q;
    },

    /** A gust blows everything lying on the ground off to the right */
    clear() {
      for (const r of resting) launch(r, 3 + rand() * 4, -(1 + rand() * 3), true);
      resting.length = 0;
      cacheDirty = true;
      for (const p of particles) if (p.kind === "petal" || p.kind === "leaf" || p.kind === "blossom") p.leaving = true;
    },

    update(dt: number, time: number, gust: number, mouse: Mouse) {
      replenish();
      updateParticles(dt, time, gust, mouse);
      updateButterflies(dt, time, mouse);
      kick(mouse);

      const tgt = GRASS_HEIGHT[season];
      grassHeight += (tgt - grassHeight) * Math.min(1, 0.03 * dt);
      const [base, tip] = GRASS[season];
      const k = Math.min(1, 0.04 * dt);
      for (let i = 0; i < 3; i++) {
        grassBase[i] = grassBase[i]! + (base[i]! - grassBase[i]!) * k;
        grassTip[i] = grassTip[i]! + (tip[i]! - grassTip[i]!) * k;
      }
    },

    draw(ctx: CanvasRenderingContext2D, time: number, gust: number, mouse: Mouse) {
      drawGrass(ctx, time, gust, mouse);
      if (resting.length) {
        if (cacheDirty) redrawCache();
        ctx.drawImage(cache, 0, H - GROUND_STRIP, W, GROUND_STRIP);
      }
      drawParticles(ctx);
      for (const b of butterflies) drawButterfly(ctx, b);
    },
  };
}
