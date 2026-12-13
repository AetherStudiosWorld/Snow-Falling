// Seasons and snowfall strength: plain data shared by the engine, the overlay and the Electron main process.

export type Season = "winter" | "spring" | "summer" | "autumn";
export const SEASONS: readonly Season[] = ["winter", "spring", "summer", "autumn"];

export type Intensity = "light" | "normal" | "blizzard";
export const INTENSITIES: readonly Intensity[] = ["light", "normal", "blizzard"];

export interface Snowfall {
  /** Number of flakes, relative to normal */
  flakes: number;
  /** Strength of the changing wind */
  gust: number;
  /** Steady wind to the right on top of it (px/frame) */
  wind: number;
  /** Falling speed */
  fall: number;
  /** How much snow each flake leaves */
  accumulation: number;
}

export const SNOWFALL: Record<Intensity, Snowfall> = {
  light: { flakes: 0.4, gust: 0.6, wind: 0, fall: 0.85, accumulation: 0.8 },
  normal: { flakes: 1, gust: 1, wind: 0, fall: 1, accumulation: 1 },
  blizzard: { flakes: 2.2, gust: 2, wind: 3.2, fall: 2.4, accumulation: 1 },
};

export const isSeason = (v: unknown): v is Season => SEASONS.includes(v as Season);
export const isIntensity = (v: unknown): v is Intensity => INTENSITIES.includes(v as Intensity);
