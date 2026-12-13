// Backdrop of the browser version: a sky, hills and pines for each season,
// with twinkling stars and the odd shooting star on top.
import { createNoise2D } from "simplex-noise";
import { createFramePacer } from "./frame-pacer.ts";
import { makeRng } from "./snowflake.ts";
import type { Season } from "./weather.ts";

interface Scene {
  /** Sky colours from top to bottom */
  sky: [string, string, string];
  /** Moon or low sun: colour and its glow ("r, g, b") */
  disc: string;
  glow: string;
  /** Height of the disc (share of the screen) and its size */
  discY: number;
  discSize: number;
  hills: [string, string];
  pine: string;
  /** Snow or light on the branches */
  branch: string;
  /** How visible the stars are */
  stars: number;
}

const SCENES: Record<Season, Scene> = {
  winter: {
    sky: ["#050a1a", "#10204a", "#2b4575"],
    disc: "#f3f6ff",
    glow: "220, 235, 255",
    discY: 0.16,
    discSize: 1,
    hills: ["#1b2d55", "#14223f"],
    pine: "#0b1730",
    branch: "rgba(225, 236, 255, 0.75)",
    stars: 1,
  },
  spring: {
    sky: ["#1b2550", "#5a4d86", "#c98aa6"],
    disc: "#fff1e6",
    glow: "255, 214, 214",
    discY: 0.2,
    discSize: 1,
    hills: ["#4a4a78", "#2f4a4c"],
    pine: "#1d3436",
    branch: "rgba(150, 205, 150, 0.28)",
    stars: 0.45,
  },
  summer: {
    sky: ["#0a1f3c", "#1f5566", "#d99a5b"],
    disc: "#ffe2a0",
    glow: "255, 205, 120",
    discY: 0.6,
    discSize: 1.5,
    hills: ["#2c5552", "#1d3d33"],
    pine: "#102a22",
    branch: "rgba(170, 205, 110, 0.25)",
    stars: 0.6,
  },
  autumn: {
    sky: ["#1d1a38", "#6b3550", "#d9743f"],
    disc: "#ffd9a8",
    glow: "255, 170, 100",
    discY: 0.5,
    discSize: 1.5,
    hills: ["#5a3040", "#3a2129"],
    pine: "#22141d",
    branch: "rgba(235, 150, 70, 0.28)",
    stars: 0.35,
  },
};

/** Crossfade between seasons (ms); matches `.sky` in style.css */
const FADE_MS = 1600;
/** Stars change slowly, so half the snow's frame rate is plenty */
const STAR_FPS = 30;

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  phase: number;
  speed: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 1 → 0 */
  life: number;
}

export function createSky(root: HTMLElement, initial: Season) {
  const noise2D = createNoise2D(makeRng(2026));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let season = initial;
  let W = 0;
  let H = 0;
  let dpr = 1;

  function makeLayer(className: string) {
    const canvas = document.createElement("canvas");
    canvas.className = className;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas, ctx };
  }

  // ---------- Still picture ----------
  function drawHills(ctx: CanvasRenderingContext2D, baseY: number, color: string, freq: number, amp: number, seed: number) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, baseY + noise2D(x * freq, seed) * amp);
    ctx.lineTo(W + 8, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawPine(ctx: CanvasRenderingContext2D, s: Scene, x: number, baseY: number, h: number) {
    const w = h * 0.42;
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const top = baseY - h + (t * h) / (tiers + 0.6);
      const bottom = top + h / 2.4;
      const half = (w / 2) * ((t + 1.4) / (tiers + 0.4));
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, bottom);
      ctx.lineTo(x - half, bottom);
      ctx.closePath();
      ctx.fillStyle = s.pine;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half * 0.55, top + (bottom - top) * 0.55);
      ctx.lineTo(x, top + (bottom - top) * 0.4);
      ctx.lineTo(x - half * 0.55, top + (bottom - top) * 0.55);
      ctx.closePath();
      ctx.fillStyle = s.branch;
      ctx.fill();
    }
    ctx.fillStyle = s.pine;
    ctx.fillRect(x - h * 0.03, baseY - 2, h * 0.06, h * 0.12);
  }

  function paint(ctx: CanvasRenderingContext2D, s: Scene) {
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.92);
    g.addColorStop(0, s.sky[0]);
    g.addColorStop(0.55, s.sky[1]);
    g.addColorStop(1, s.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const x = W * 0.82;
    const y = H * s.discY;
    const r = Math.min(W, H) * 0.045 * s.discSize;
    const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 6);
    glow.addColorStop(0, `rgba(${s.glow}, 0.35)`);
    glow.addColorStop(1, `rgba(${s.glow}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = s.disc;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    drawHills(ctx, H * 0.78, s.hills[0], 0.004, 40, 7);
    drawHills(ctx, H * 0.86, s.hills[1], 0.007, 30, 13);

    const rng = makeRng(7);
    const trees = Math.max(6, Math.round(W / 90));
    for (let i = 0; i < trees; i++) {
      const tx = rng() * W;
      const h = 50 + rng() * 90;
      drawPine(ctx, s, tx, H * 0.9 + rng() * H * 0.06, h);
    }
  }

  let picture: HTMLCanvasElement | null = null;

  /** Puts the season's picture up; with `fade` it appears over the old one */
  function show(fade: boolean) {
    const old = picture;
    const layer = makeLayer("sky");
    paint(layer.ctx, SCENES[season]);
    picture = layer.canvas;
    if (old && fade) {
      picture.style.opacity = "0";
      old.after(picture);
      // the browser has to see opacity 0 once for the transition to run
      picture.getBoundingClientRect();
      picture.style.opacity = "1";
      setTimeout(() => old.remove(), FADE_MS);
    } else {
      for (const c of root.querySelectorAll(".sky")) c.remove();
      root.prepend(picture);
    }
  }

  // ---------- Stars ----------
  let stars: Star[] = [];
  let starLayer = makeLayer("stars");
  let starAlpha = SCENES[initial].stars;
  let meteor: Meteor | null = null;
  let nextMeteor = 4000;

  function buildStars() {
    starLayer.canvas.remove();
    starLayer = makeLayer("stars");
    root.append(starLayer.canvas);
    const rng = makeRng(42);
    stars = Array.from({ length: Math.round((W * H) / 5000) }, () => ({
      x: rng() * W,
      y: rng() * H * 0.62,
      r: rng() * 1.1 + 0.2,
      a: 0.15 + rng() * 0.6,
      phase: rng() * Math.PI * 2,
      speed: 0.0006 + rng() * 0.0018,
    }));
    meteor = null;
  }

  function drawMeteor(ctx: CanvasRenderingContext2D, m: Meteor) {
    const tail = 14;
    const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail);
    g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    g.addColorStop(1, "rgba(200, 220, 255, 0)");
    ctx.globalAlpha = Math.min(1, m.life * 2) * starAlpha;
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail);
    ctx.stroke();
  }

  const pacer = createFramePacer(STAR_FPS);
  let last = performance.now();

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!pacer.ready(now)) return;
    const ms = Math.min(now - last, 100);
    last = now;
    const { ctx } = starLayer;
    starAlpha += (SCENES[season].stars - starAlpha) * Math.min(1, ms / 500);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    for (const s of stars) {
      const twinkle = calm.matches ? 1 : 0.72 + 0.28 * Math.sin(now * s.speed + s.phase);
      // stars near the horizon drown in its light
      ctx.globalAlpha = s.a * twinkle * starAlpha * (1 - (s.y / H) * 1.1);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (meteor) {
      const k = ms / 16.67;
      meteor.x += meteor.vx * k;
      meteor.y += meteor.vy * k;
      meteor.life -= 0.018 * k;
      if (meteor.life <= 0) meteor = null;
      else drawMeteor(ctx, meteor);
    } else if (!calm.matches && (nextMeteor -= ms) <= 0) {
      nextMeteor = 7000 + Math.random() * 14000;
      const speed = 8 + Math.random() * 5;
      const angle = 0.3 + Math.random() * 0.35;
      meteor = {
        x: W * Math.random() * 0.7,
        y: H * Math.random() * 0.25,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
      };
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    show(false);
    buildStars();
  }

  resize();
  requestAnimationFrame(frame);

  return {
    resize,
    setSeason(next: Season) {
      if (next === season) return;
      season = next;
      show(true);
    },
  };
}
