// Shared game types and physics constants.

/** What the game needs from the snow engine. */
export interface World {
  width(): number;
  /** y coordinate of the snow surface at x */
  groundAt(x: number): number;
  /**
   * Removes up to `depth` px of ground snow from every column within `halfWidth` px of x.
   * Returns the area actually removed (px²).
   */
  dig(x: number, depth: number, halfWidth?: number): number;
  /** Returns melted snow to the ground layer (same units as Drift.add). */
  addSnow(x: number, amount: number): void;
}

export const MIN_R = 9;
export const MAX_R = 180;
/** How far stacked balls sink into each other (1 = just touching) */
export const SIT = 0.8;
export const GRAVITY = 0.55;
/** How densely the dug-up snow packs onto a rolling ball */
export const ROLL_GAIN = 1.7;
/** Landing faster than this shatters a ball (≈ a 140 px drop) */
export const SHATTER_V = 12.5;
export const SHATTER_ON_BALL_V = 16;

export interface Spot {
  /** Polar position on the ball, rotates with it */
  a: number;
  d: number;
  s: number;
  /** lump: soft bump, pit: small dent, glint: sparkling grain */
  kind: "lump" | "pit" | "glint";
}

export interface Ball {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  /** Roll angle: texture and rim turn with it */
  angle: number;
  tilt: number;
  state: "ground" | "rolling" | "carried" | "falling" | "stacked";
  below: Ball | null;
  above: Ball | null;
  /** Brief flattening on impact (snow doesn't bounce, it thuds) */
  squash: number;
  /** Irregular rim radii */
  edge: number[];
  /** Appear animation (0 → 1) */
  pop: number;
  spots: Spot[];
  snowman: Snowman | null;
}

export interface Snowman {
  base: Ball;
  mid: Ball;
  head: Ball;
  /** Seconds since built — decorations fade in, then it idles */
  t: number;
  nextBlink: number;
  blink: number;
  nextWave: number;
  wave: number;
  /** Hop animation (1 → 0) */
  hop: number;
  /** Smoothed gaze direction (-1..1), the eyes follow the cursor */
  lookX: number;
  lookY: number;
  /** Fade-out after being taken apart (0 = visible, 1 = gone) */
  vanish: number;
}

/** A piece of a shattered ball */
export interface Chunk {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  /** Radius factors for an irregular outline */
  pts: number[];
  /** Medium chunk: crumbles again when it hits the ground */
  big: boolean;
  grounded: boolean;
  /** Frames to rest on the ground before sinking in */
  wait: number;
  /** How far it has sunk into the snow (0 → 1) */
  sink: number;
  /** Snow returned to the ground while sinking */
  snow: number;
}
