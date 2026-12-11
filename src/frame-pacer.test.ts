import { describe, expect, test } from "bun:test";
import { createFramePacer } from "./frame-pacer.ts";

/** Runs the pacer on a screen refreshing at `hz` for `seconds`; returns frames run per second */
function fpsOn(hz: number, seconds = 10) {
  const pacer = createFramePacer(60);
  let frames = 0;
  for (let i = 1; i <= hz * seconds; i++) if (pacer.ready((i * 1000) / hz)) frames++;
  return frames / seconds;
}

describe("frame pacer", () => {
  for (const hz of [60, 75, 90, 120, 144, 165, 240]) {
    test(`runs at 60 fps on a ${hz} Hz screen`, () => {
      expect(fpsOn(hz)).toBeCloseTo(60, 0);
    });
  }

  test("never exceeds the refresh rate of a slower screen", () => {
    expect(fpsOn(50)).toBeCloseTo(50, 0);
  });

  test("doesn't rush to catch up after a long pause", () => {
    const pacer = createFramePacer(60);
    expect(pacer.ready(0)).toBe(true);
    expect(pacer.ready(5000)).toBe(true);
    // the next vsync on a 60 Hz screen runs, a second one in the same instant doesn't
    expect(pacer.ready(5016.7)).toBe(true);
    expect(pacer.ready(5017)).toBe(false);
  });
});
