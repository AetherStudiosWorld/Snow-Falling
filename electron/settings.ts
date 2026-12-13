// What the app remembers between runs.
import { isIntensity, isSeason, type Intensity, type Season } from "../src/weather.ts";

export interface Settings {
  season: Season;
  intensity: Intensity;
  /** Stop the snow on a display while a fullscreen app (video, game) is on it */
  pauseInFullscreen: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { season: "winter", intensity: "normal", pauseInFullscreen: true };

/** Reads the settings file's text; anything missing or invalid falls back to its default */
export function parseSettings(text: string): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try {
    raw = JSON.parse(text) ?? {};
  } catch {
    // damaged file
  }
  return {
    season: isSeason(raw.season) ? raw.season : DEFAULT_SETTINGS.season,
    intensity: isIntensity(raw.intensity) ? raw.intensity : DEFAULT_SETTINGS.intensity,
    pauseInFullscreen:
      typeof raw.pauseInFullscreen === "boolean" ? raw.pauseInFullscreen : DEFAULT_SETTINGS.pauseInFullscreen,
  };
}
