import { describe, expect, test } from "bun:test";
import { createDrift, DRIFT_STEP } from "./drift.ts";

const make = (maxHeight = 140) => {
  const drift = createDrift({ maxHeight, accumulation: 1, minHeight: 4, initial: 10 });
  drift.resize(400);
  return drift;
};

describe("drift", () => {
  test("never piles up past maxHeight", () => {
    const drift = make(140);
    for (let i = 0; i < 20_000; i++) drift.add(200, 5);
    for (let i = 0; i < 600; i++) drift.update(1);
    expect(Math.max(...drift.columns)).toBeLessThanOrEqual(140);
  });

  test("is off when maxHeight is 0", () => {
    const drift = make(0);
    drift.add(200, 100);
    expect(drift.enabled).toBe(false);
    expect(drift.heightAt(200)).toBe(0);
  });

  test("dig removes snow down to the minimum and reports the area", () => {
    const drift = make();
    const before = drift.heightAt(200);
    const removed = drift.dig(200, 100, 8);
    expect(drift.heightAt(200)).toBe(4);
    const columns = Math.floor(16 / DRIFT_STEP) + 1;
    expect(removed).toBeGreaterThan(0);
    expect(removed).toBeLessThanOrEqual(columns * (before + 3) * DRIFT_STEP);
  });

  test("fine snow raises the layer only while it's snowing", () => {
    const melted = make();
    const snowing = make();
    const start = melted.heightAt(200);
    for (let i = 0; i < 6000; i++) {
      melted.update(1, false);
      snowing.update(1, true);
    }
    expect(melted.heightAt(200)).toBeLessThanOrEqual(start + 0.01);
    expect(snowing.heightAt(200)).toBeGreaterThan(start + 5);
  });

  test("blowUntil clears up to x and leaves the rest", () => {
    const drift = make();
    for (let x = 0; x <= 400; x += 10) drift.add(x, 20);
    drift.blowUntil(200, 100);
    expect(drift.heightAt(100)).toBe(4);
    expect(drift.heightAt(350)).toBeGreaterThan(4);
  });

  test("shed returns what it took", () => {
    const drift = make();
    const before = drift.heightAt(200);
    const out = drift.shed(0.5);
    const i = Math.round(200 / DRIFT_STEP);
    expect(out[i]).toBeCloseTo((before - 4) * 0.5, 5);
    expect(drift.heightAt(200)).toBeCloseTo(before - out[i]!, 5);
  });
});
