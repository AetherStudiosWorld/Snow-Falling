// A layer of settled snow, used both for the ground and for the tops of windows.
// Piling up, smoothing, digging, shedding and clearing.

/** The layer is made of columns this wide (px) */
export const DRIFT_STEP = 4;
/** Slopes steeper than this slide sideways (angle of repose) */
const MAX_SLOPE = 2.2;
/** Slow smoothing that rounds off peaks */
const SMOOTH = 0.05;
/** Invisible fine snow that slowly raises the whole layer (~0.1 px/s) */
const FINE_SNOW = 0.0017;

/**
 * Wide, soft (Gaussian) spread: snow lands around a point, not on it.
 * Sums to 3.4, so add(x, 1) adds about 13.6 px² of snow.
 */
const KERNEL = (() => {
  const k: number[] = [];
  for (let i = -7; i <= 7; i++) k.push(Math.exp(-(i * i) / (2 * 3.2 * 3.2)));
  const sum = k.reduce((a, b) => a + b, 0);
  return k.map((v) => (v / sum) * 3.4);
})();
/** Area added by add(x, 1) (px²) */
export const SNOW_UNIT_AREA = 3.4 * DRIFT_STEP;

export interface DriftOptions {
  maxHeight: number;
  accumulation: number;
  /** The layer never drops below this (a little ground snow always stays) */
  minHeight?: number;
  /** Starting depth */
  initial?: number;
  /** Snow rounds off at the ends (for snow on top of windows) */
  edges?: boolean;
}

export type Drift = ReturnType<typeof createDrift>;

export function createDrift({ maxHeight, accumulation, minHeight = 4, initial = 10, edges = false }: DriftOptions) {
  const min = Math.min(minHeight, maxHeight);
  const enabled = maxHeight > 0;
  let cols = new Float32Array(0);
  let tmp = new Float32Array(0);
  let width = 0;

  const indexAt = (x: number) => Math.max(0, Math.min(cols.length - 1, Math.round(x / DRIFT_STEP)));

  return {
    enabled,
    /** Column heights (each DRIFT_STEP px wide) */
    get columns(): Readonly<Float32Array> {
      return cols;
    },

    /** When the width changes, the existing snow is kept */
    resize(w: number) {
      width = w;
      const old = cols;
      cols = new Float32Array(Math.max(2, Math.ceil(w / DRIFT_STEP) + 1));
      for (let i = 0; i < cols.length; i++) {
        cols[i] = old.length
          ? old[Math.min(old.length - 1, i)]!
          : Math.min(maxHeight, Math.max(min, initial + (initial > 0 ? Math.sin(i * 0.05) * 3 : 0)));
      }
    },

    heightAt(x: number) {
      return enabled ? cols[indexAt(x)]! : 0;
    },

    /** Adds snow around x (1 unit = SNOW_UNIT_AREA px²) */
    add(x: number, amount: number) {
      if (!enabled) return;
      const i = Math.round(x / DRIFT_STEP);
      const half = (KERNEL.length - 1) / 2;
      for (let k = 0; k < KERNEL.length; k++) {
        const j = i + k - half;
        if (j >= 0 && j < cols.length) cols[j] = Math.min(maxHeight, cols[j]! + amount * KERNEL[k]!);
      }
    },

    /** Removes snow; returns the area actually removed (px²) */
    dig(x: number, depth: number, halfWidth = 8) {
      if (!enabled) return 0;
      let removed = 0;
      const from = Math.max(0, Math.ceil((x - halfWidth) / DRIFT_STEP));
      const to = Math.min(cols.length - 1, Math.floor((x + halfWidth) / DRIFT_STEP));
      for (let j = from; j <= to; j++) {
        const take = Math.min(depth, Math.max(0, cols[j]! - min));
        cols[j] = cols[j]! - take;
        removed += take * DRIFT_STEP;
      }
      return removed;
    },

    /**
     * Removes `fraction` of the snow from every column between fromX and toX.
     * Returns the removed depth per column — the caller turns it into falling clumps.
     */
    shed(fraction: number, fromX = 0, toX = Infinity) {
      const out = new Float32Array(cols.length);
      for (let i = 0; i < cols.length; i++) {
        const x = i * DRIFT_STEP;
        if (x < fromX || x > toX) continue;
        const take = Math.max(0, cols[i]! - min) * fraction;
        cols[i] = cols[i]! - take;
        out[i] = take;
      }
      return out;
    },

    /** Clearing wind: snow up to x quickly blows away */
    blowUntil(x: number, dt: number) {
      const k = Math.min(1, 0.3 * dt);
      for (let i = 0; i < cols.length && i * DRIFT_STEP <= x; i++) cols[i] = cols[i]! + (min - cols[i]!) * k;
    },

    /** `snowing`: the invisible fine snow keeps raising the layer (only in winter) */
    update(dt: number, snowing = true) {
      if (!enabled) return;
      // gentle smoothing: peaks round off but the pile stays where it landed
      if (tmp.length !== cols.length) tmp = new Float32Array(cols.length);
      tmp.set(cols);
      const k = Math.min(0.25, SMOOTH * dt);
      for (let i = 1; i < cols.length - 1; i++) {
        cols[i] = tmp[i]! + k * (tmp[i - 1]! + tmp[i + 1]! - 2 * tmp[i]!);
      }

      // avalanche: only overly steep slopes level out
      for (let pass = 0; pass < 2; pass++) {
        for (let n = 0; n < cols.length - 1; n++) {
          const i = pass === 0 ? n : cols.length - 2 - n;
          const diff = cols[i]! - cols[i + 1]!;
          if (Math.abs(diff) <= MAX_SLOPE) continue;
          const move = (Math.abs(diff) - MAX_SLOPE) * 0.25 * Math.sign(diff);
          cols[i] = cols[i]! - move;
          cols[i + 1] = cols[i + 1]! + move;
        }
      }

      const fine = snowing ? FINE_SNOW * accumulation * dt : 0;
      const last = cols.length - 1;
      for (let i = 0; i <= last; i++) {
        let h = Math.min(maxHeight, Math.max(min, cols[i]! + fine));
        // snow rounds off at the window edges
        if (edges) h = Math.min(h, 1.5 + Math.min(i, last - i) * DRIFT_STEP * 0.8);
        cols[i] = h;
      }
    },

    /** Draws the layer with its base at `baseY`, growing upward */
    draw(ctx: CanvasRenderingContext2D, baseY: number, time: number, opacity: number) {
      if (!enabled) return;
      const top = (i: number) => baseY - cols[i]!;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(0, top(0));
      // smooth surface: a curve through the column tops
      for (let i = 1; i < cols.length - 1; i++) {
        const x = i * DRIFT_STEP;
        ctx.quadraticCurveTo(x, top(i), x + DRIFT_STEP / 2, (top(i) + top(i + 1)) / 2);
      }
      ctx.lineTo(width, top(cols.length - 1));
      ctx.lineTo(width, baseY);
      ctx.closePath();

      const g = ctx.createLinearGradient(0, baseY - Math.min(maxHeight, 160), 0, baseY);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#edf2f9");
      ctx.globalAlpha = opacity;
      ctx.fillStyle = g;
      ctx.fill();
      // thin blue-grey outline so white snow stays visible on light backgrounds
      ctx.strokeStyle = "rgba(120, 140, 170, 0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // sparkles twinkling on the snow surface
      ctx.fillStyle = "#ffffff";
      for (let i = 3; i < cols.length; i += 7) {
        const tw = Math.sin(time * 0.045 + i * 1.73) * Math.sin(time * 0.017 + i * 0.61);
        const depth = cols[i]!;
        if (tw < 0.82 || depth < 8) continue;
        const a = (tw - 0.82) / 0.18;
        const x = i * DRIFT_STEP + ((i * 37) % 4);
        const y = baseY - depth + 2 + ((i * 53) % Math.max(1, Math.min(depth - 3, 30)));
        ctx.globalAlpha = a * opacity;
        ctx.fillRect(x - 0.6, y - 2.2 * a, 1.2, 4.4 * a);
        ctx.fillRect(x - 2.2 * a, y - 0.6, 4.4 * a, 1.2);
      }
      ctx.globalAlpha = 1;
    },
  };
}
