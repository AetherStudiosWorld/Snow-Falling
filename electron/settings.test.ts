import { expect, test } from "bun:test";
import { fullscreenInFront } from "./fullscreen.ts";
import { DEFAULT_SETTINGS, parseSettings } from "./settings.ts";

test("settings survive a round trip", () => {
  const s = { season: "autumn", intensity: "blizzard", pauseInFullscreen: false } as const;
  expect(parseSettings(JSON.stringify(s))).toEqual(s);
});

test("a 1.0.0 settings file keeps its season and gets the new defaults", () => {
  expect(parseSettings('{"season":"spring"}')).toEqual({ ...DEFAULT_SETTINGS, season: "spring" });
});

test("damaged or invalid settings fall back to the defaults", () => {
  for (const text of ["", "{", "null", "[]", '{"season":"monsoon","intensity":9,"pauseInFullscreen":"no"}']) {
    expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS);
  }
});

const left = { x: 0, y: 0, width: 1920, height: 1080 };
const right = { x: 1920, y: 0, width: 1920, height: 1080 };
const video = { x: 0, y: 0, w: 1920, h: 1080, fullscreen: true };
const editor = { x: 100, y: 100, w: 800, h: 600, fullscreen: false };

test("only the display with the fullscreen app is paused", () => {
  expect(fullscreenInFront([video], left)).toBe(true);
  expect(fullscreenInFront([video], right)).toBe(false);
  expect(fullscreenInFront([], left)).toBe(false);
});

test("a fullscreen app behind another window doesn't count", () => {
  expect(fullscreenInFront([editor, video], left)).toBe(false);
  expect(fullscreenInFront([{ ...editor, x: 2500 }, video], left)).toBe(true);
});
