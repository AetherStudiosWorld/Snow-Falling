// The weather engine, shared by the browser scene and the desktop overlay.
// Winter is the snow (flakes, drifts, snow on windows, the snowman game);
// spring, summer and autumn come from ./seasons.
import { createNoise2D } from "simplex-noise";
import { createDrift, SNOW_UNIT_AREA } from "./drift.ts";
import { createFramePacer } from "./frame-pacer.ts";
import { createSnowmanGame } from "./game/index.ts";
import { createSeasonFx } from "./seasons/index.ts";
import { createClumpSprite, createDotSprite, createSnowflakeSprite, makeRng } from "./snowflake.ts";
import { createSurfaces, type AppWindow } from "./surfaces.ts";
import { SNOWFALL, type Intensity, type Season } from "./weather.ts";

export interface SnowOptions {
  /** Snowfall density: one flake per this many px² of screen */
  areaPerFlake: number;
  maxFlakes: number;
  /** Largest crystal radius (px) — keeps flakes from getting too big */
  maxRadius: number;
  minCrystalRadius: number;
  /** Number of distinct flake shapes */
  spriteVariants: number;
  /** Tallest the ground snow can pile up (px), 0 = off */
  maxDrift: number;
  /** How fast snow piles up (1 = normal) */
  accumulation: number;
  opacity: number;
  /** Snowball and snowman game (mouse) */
  interactive: boolean;
}

export const DEFAULT_OPTIONS: SnowOptions = {
  areaPerFlake: 7000,
  maxFlakes: 450,
  maxRadius: 10,
  minCrystalRadius: 4.5,
  spriteVariants: 36,
  maxDrift: 120,
  accumulation: 1,
  opacity: 1,
  interactive: true,
};

interface Flake {
  x: number;
  y: number;
  /** Depth: 0 = far away, 1 = close */
  z: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  phase: number;
  sprite: HTMLCanvasElement;
  drawSize: number;
  alpha: number;
}

interface Sprite {
  img: HTMLCanvasElement;
  /** Draw size (CSS px) */
  size: number;
}

/** The farthest flakes are drawn as small dots */
const DOT_DEPTH = 0.3;
/** Closer than this, some flakes are crystals; the rest are fluffy clumps */
const CRYSTAL_DEPTH = 0.7;
/** The clearing wind crosses the screen in this many frames */
const SWEEP_FRAMES = 85;
const SWEEP_WIND = 5;
/** Pressing this close above the ground snow starts a snowball (px) */
const GROUND_GRAB = 14;
/** The cursor stirs flakes within this radius (px) */
const MOUSE_RADIUS = 120;
/** Frame rate cap: no extra work on 75/120/144 Hz screens */
const MAX_FPS = 60;
/** Average frame time that counts as struggling (ms) */
const SLOW_FRAME_MS = 24;
/** Fewest flakes the adaptive quality goes down to, as a share of the full count */
const MIN_QUALITY = 0.3;

export function startSnow(canvas: HTMLCanvasElement, opts: Partial<SnowOptions> = {}) {
  const CONFIG: SnowOptions = { ...DEFAULT_OPTIONS, ...opts };
  const ctx = canvas.getContext("2d")!;
  const noise2D = createNoise2D(makeRng(2026));
  const rand = Math.random;
  const drift = createDrift({ maxHeight: CONFIG.maxDrift, accumulation: CONFIG.accumulation });
  const groundAt = (x: number) => H - drift.heightAt(x);

  let W = 0;
  let H = 0;
  let dpr = 0;

  // ---------- Sprites ----------
  let crystalSprites: Sprite[] = [];
  let clumpSprites: Sprite[] = [];
  let dotSprites: Sprite[] = [];

  function buildSprites() {
    const sprite = (img: HTMLCanvasElement) => ({ img, size: img.width / dpr });
    const { minCrystalRadius: min, maxRadius: max, spriteVariants: n } = CONFIG;
    crystalSprites = [];
    clumpSprites = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      crystalSprites.push(sprite(createSnowflakeSprite(min + t * (max - min), 1000 + i * 7919, dpr)));
      // clumps are smaller than crystals: 2.2 .. maxRadius * 0.6
      clumpSprites.push(sprite(createClumpSprite(2.2 + t * (max * 0.6 - 2.2), 500 + i * 104729, dpr)));
    }
    dotSprites = [1.1, 1.4, 1.7, 2.0].map((r) => sprite(createDotSprite(r, dpr)));
  }

  // ---------- Flakes ----------
  const flakes: Flake[] = [];

  function makeFlake(randomY: boolean): Flake {
    const z = Math.pow(rand(), 1.1); // slightly more distant flakes — a sense of depth
    // closer flakes may use bigger sprites, never beyond maxRadius
    const sizedPick = (list: Sprite[]) => {
      const t = (z - DOT_DEPTH) / (1 - DOT_DEPTH);
      return list[Math.floor(rand() * Math.max(1, Math.floor(t * list.length)))]!;
    };
    let sprite: Sprite;
    if (z < DOT_DEPTH) sprite = dotSprites[Math.floor(rand() * dotSprites.length)]!;
    else if (z > CRYSTAL_DEPTH && rand() < 0.55) sprite = sizedPick(crystalSprites);
    else sprite = sizedPick(clumpSprites);
    return {
      x: rand() * W,
      y: randomY ? rand() * H : -sprite.size - rand() * 40,
      z,
      vx: 0,
      vy: 0,
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.02 * (0.4 + z),
      phase: rand() * Math.PI * 2,
      sprite: sprite.img,
      drawSize: sprite.size,
      alpha: (0.85 + z * 0.15) * CONFIG.opacity,
    };
  }

  /** 1 = full snowfall; lowered on slow machines so the desktop never stutters */
  let quality = 1;
  let season: Season = "winter";
  let intensity: Intensity = "normal";
  /** Current strength; eases toward SNOWFALL[intensity] so the wind picks up and dies down gradually */
  const snowfall = { ...SNOWFALL.normal };
  /** How many flakes should be falling; extra ones retire when they land */
  let flakeTarget = 0;

  /**
   * Tops the flakes up to the target. `arrive` spreads the new ones above the screen so a
   * returning winter starts gently instead of all at once.
   */
  function syncFlakeCount(arrive = false) {
    flakeTarget = season === "winter" ? Math.round(Math.min(CONFIG.maxFlakes, (W * H) / CONFIG.areaPerFlake) * quality * SNOWFALL[intensity].flakes) : 0;
    while (flakes.length < flakeTarget) {
      const f = makeFlake(!arrive);
      if (arrive) f.y = -f.drawSize - rand() * H;
      flakes.push(f);
    }
  }

  // ---------- Cursor wind ----------
  const mouse = { x: -9999, y: -9999, vx: 0, vy: 0 };

  /** Cursor position from outside (pointermove in the browser, Electron on the desktop) */
  function setPointer(x: number, y: number) {
    let vx = x - mouse.x;
    let vy = y - mouse.y;
    if (Math.abs(vx) > 200 || Math.abs(vy) > 200) vx = vy = 0; // no jump on the first move
    Object.assign(mouse, { x, y, vx, vy });
    game.setPointer(x, y);
  }

  function clearPointer() {
    mouse.x = mouse.y = -9999;
  }

  /** Global wind: slowly changing noise */
  const gustAt = (time: number) => noise2D(time * 0.002, 0) * 0.9 + noise2D(time * 0.0007, 10) * 0.6;

  function updateSnowfall(dt: number) {
    const goal = SNOWFALL[intensity];
    const k = Math.min(1, 0.02 * dt);
    for (const key of ["gust", "wind", "fall", "accumulation"] as const) snowfall[key] += (goal[key] - snowfall[key]) * k;
  }

  /** A landed flake starts over at the top, or retires if there are too many (or it's not winter) */
  function recycle(i: number) {
    if (flakes.length > flakeTarget) {
      flakes[i] = flakes[flakes.length - 1]!;
      flakes.pop();
    } else Object.assign(flakes[i]!, makeFlake(false));
  }

  function updateFlakes(dt: number, time: number) {
    const gust = gustAt(time) * snowfall.gust + snowfall.wind;
    // once winter is over, flakes that still land melt instead of piling up out of sight
    const settles = season === "winter";

    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i]!;
      // winter is over: the flakes still in the air melt away in a few seconds
      if (!settles) {
        f.alpha -= 0.006 * dt;
        if (f.alpha <= 0) {
          recycle(i);
          continue;
        }
      }
      const depth = 0.35 + f.z * 0.65; // parallax: closer flakes move faster
      const localWind = gust + noise2D(f.x * 0.002, f.y * 0.002 + time * 0.003) * 0.35;
      const sway = Math.sin(time * 0.03 + f.phase) * 0.35;
      let targetVx = (localWind + sway) * depth;
      // slow, light fall — real snowflakes drift down at about 1 m/s
      const targetVy = (0.35 + f.z * 0.8) * depth * snowfall.fall;

      const d = Math.hypot(f.x - mouse.x, f.y - mouse.y);
      if (d < MOUSE_RADIUS) {
        const k = 1 - d / MOUSE_RADIUS;
        targetVx += mouse.vx * 0.12 * k;
        f.vy += mouse.vy * 0.02 * k;
      }

      const y0 = f.y;
      f.vx += (targetVx - f.vx) * 0.05 * dt;
      f.vy += (targetVy - f.vy) * 0.05 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;

      // wrap around the screen edges
      if (f.x < -20) f.x += W + 40;
      else if (f.x > W + 20) f.x -= W + 40;

      // landed on a window or on the ground — snow piles up right there
      const amount = settles ? (0.25 + f.z * 0.75) * 12 * CONFIG.accumulation * snowfall.accumulation : 0;
      if (surfaces.catchFlake(f.x, y0, f.y, amount)) {
        recycle(i);
      } else if (f.y > groundAt(f.x) - f.drawSize * 0.2) {
        if (settles) drift.add(f.x, amount);
        recycle(i);
      }
    }
    mouse.vx *= 0.9;
    mouse.vy *= 0.9;
  }

  function drawFlakes() {
    for (const f of flakes) {
      const s = f.drawSize;
      ctx.globalAlpha = f.alpha;
      // round dots look the same at any angle
      if (f.z < DOT_DEPTH) {
        ctx.drawImage(f.sprite, f.x - s / 2, f.y - s / 2, s, s);
        continue;
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.drawImage(f.sprite, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Snow on other apps' windows ----------
  const surfaces = createSurfaces({
    accumulation: CONFIG.accumulation,
    groundAt,
    landOnGround: (x, area) => drift.add(x, area / SNOW_UNIT_AREA),
  });

  // ---------- Spring, summer, autumn ----------
  const seasonFx = createSeasonFx(noise2D);
  /** Snow layers fade out when winter ends and back in when it returns */
  let snowAlpha = 1;

  function setSeason(next: Season) {
    if (next === season) return;
    const wasWinter = season === "winter";
    season = next;
    seasonFx.setSeason(next);
    if (wasWinter) clear(); // the snow blows away
    syncFlakeCount(true);
  }

  function setIntensity(next: Intensity) {
    if (next === intensity) return;
    intensity = next;
    syncFlakeCount(true);
  }

  // ---------- Snowman game ----------
  const game = createSnowmanGame(ctx, {
    width: () => W,
    groundAt,
    dig: (x, depth, halfWidth) => drift.dig(x, depth, halfWidth),
    addSnow: (x, amount) => drift.add(x, amount),
  });

  // ---------- Clearing ----------
  let sweepX = -1;

  /** A gust sweeps left to right, clearing the ground snow, the balls and fallen leaves */
  function clear() {
    seasonFx.clear();
    if (sweepX >= 0) return;
    game.cancelDrag();
    sweepX = 0;
  }

  function updateSweep(dt: number) {
    if (sweepX < 0) return;
    const prev = sweepX;
    sweepX += (W / SWEEP_FRAMES) * dt;
    drift.blowUntil(sweepX, dt);
    surfaces.blowUntil(sweepX, dt);
    // a flurry along the front of the gust
    for (let x = prev; x < sweepX; x += 6) {
      const depth = drift.heightAt(x);
      for (let k = depth > 10 ? 2 : 1; k > 0; k--) game.windPuff(x, H - depth, SWEEP_WIND);
    }
    game.sweepTo(sweepX, SWEEP_WIND);
    if (sweepX > W + 40) {
      // whatever the gust left behind goes too: everything ends up clean
      drift.blowUntil(Infinity, 100);
      surfaces.blowUntil(Infinity, 100);
      game.sweepTo(Infinity, SWEEP_WIND);
      sweepX = -1;
    }
  }

  const cursorAt = (x: number, y: number) => (season === "winter" ? game.cursorAt(x, y) : "default");

  // Real pointer events: always in the browser, on the desktop only while the overlay catches the mouse
  if (CONFIG.interactive) {
    window.addEventListener("pointerdown", (e) => {
      // snowballs only in winter
      if (e.button !== 0 || season !== "winter") return;
      game.onDown(e.clientX, e.clientY);
      document.body.style.cursor = cursorAt(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", (e) => {
      setPointer(e.clientX, e.clientY);
      game.onMove(e.clientX, e.clientY);
      document.body.style.cursor = cursorAt(e.clientX, e.clientY);
    });
    for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => game.onUp());
    window.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey && !e.altKey) clear();
    });
  }

  // ---------- Size ----------
  /** Lower resolution once the machine has shown it can't keep up */
  let lowRes = false;

  function resize() {
    const newDpr = lowRes ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const dprChanged = newDpr !== dpr;
    dpr = newDpr;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (dprChanged) {
      buildSprites();
      flakes.length = 0;
    }
    drift.resize(W);
    syncFlakeCount();
    seasonFx.resize(W, H, dpr);
    game.resize();
  }

  // ---------- Animation ----------
  const pacer = createFramePacer(MAX_FPS);
  let last = performance.now();
  let time = 0;
  let running = true;
  let frameId = 0;
  /** Smoothed frame time (ms) and when quality last changed */
  let avgFrame = 16.7;
  let lastTune = 0;

  /** Fewer flakes (and lower resolution) when frames run long; more again when there's headroom */
  function tuneQuality(now: number, frameMs: number) {
    avgFrame += (Math.min(frameMs, 100) - avgFrame) * 0.05;
    if (now - lastTune < 1500) return;
    if (avgFrame > SLOW_FRAME_MS && quality > MIN_QUALITY) {
      quality = Math.max(MIN_QUALITY, quality * 0.75);
      if (quality < 0.6 && !lowRes && dpr > 1) {
        lowRes = true;
        resize();
      }
    } else if (avgFrame < pacer.interval + 1 && quality < 1) {
      quality = Math.min(1, quality + 0.1);
    } else return;
    lastTune = now;
    seasonFx.setQuality(quality);
    syncFlakeCount();
  }

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    if (!pacer.ready(now)) return;
    const elapsed = now - last;
    tuneQuality(now, elapsed);
    // no big jump after the tab was hidden
    const dt = Math.min(elapsed, 50) / 16.67;
    last = now;
    time += dt;

    const gust = gustAt(time);
    updateSnowfall(dt);
    updateFlakes(dt, time);
    updateSweep(dt);
    drift.update(dt, season === "winter");
    surfaces.update(dt, now, season === "winter");
    game.update(dt);
    seasonFx.update(dt, time, gust, mouse);
    snowAlpha += ((season === "winter" ? 1 : 0) - snowAlpha) * Math.min(1, 0.03 * dt);

    ctx.clearRect(0, 0, W, H);
    const snowOpacity = CONFIG.opacity * snowAlpha;
    if (snowOpacity > 0.01) surfaces.draw(ctx, snowOpacity, now);
    drawFlakes();
    seasonFx.draw(ctx, time, gust, mouse);
    // a heavy impact shakes the ground and the balls a little
    const shake = game.shakeOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    if (snowOpacity > 0.01) drift.draw(ctx, H, time, snowOpacity);
    game.draw();
    ctx.restore();
  }

  resize();
  frameId = requestAnimationFrame(frame);

  return {
    resize,
    clear,
    setPointer,
    clearPointer,
    setSeason,
    get season() {
      return season;
    },
    /** How hard it snows (winter only) */
    setIntensity,
    /** Other apps' windows, in overlay coordinates, topmost first */
    setWindows: (list: AppWindow[]) => surfaces.setWindows(list),
    /** A ball is being dragged */
    get dragging() {
      return game.dragging;
    },
    /** Let go of the dragged ball (Ctrl was released) */
    release() {
      game.onUp();
      document.body.style.cursor = "default";
    },
    /**
     * Should the click-through overlay catch the mouse at (x, y)? In winter, yes over balls
     * and snowmen and over the ground snow, which is drawn above every window.
     */
    wantsPointer(x: number, y: number) {
      if (!CONFIG.interactive || season !== "winter") return false;
      if (game.wantsPointer(x, y)) return true;
      return drift.heightAt(x) > 1 && y >= groundAt(x) - GROUND_GRAB;
    },
    pause() {
      running = false;
      // a frame left in the queue would start a second loop if resume() came before it ran
      cancelAnimationFrame(frameId);
      ctx.clearRect(0, 0, W, H);
    },
    resume() {
      if (running) return;
      running = true;
      last = performance.now();
      pacer.reset(last);
      frameId = requestAnimationFrame(frame);
    },
  };
}
