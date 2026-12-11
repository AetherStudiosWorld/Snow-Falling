import { describe, expect, test } from "bun:test";
import { cornerDrop, createSurfaces, subtract } from "./surfaces.ts";

describe("subtract", () => {
  test("cuts a hole in the middle", () => {
    expect(subtract([[0, 100]], 30, 60)).toEqual([
      [0, 30],
      [60, 100],
    ]);
  });

  test("keeps spans the cut doesn't touch and drops fully covered ones", () => {
    expect(
      subtract(
        [
          [0, 10],
          [20, 30],
        ],
        15,
        40,
      ),
    ).toEqual([[0, 10]]);
  });
});

describe("cornerDrop", () => {
  test("is flat away from the corners and curves down at the sides", () => {
    expect(cornerDrop(200, 400)).toBe(0);
    expect(cornerDrop(0, 400)).toBeGreaterThan(cornerDrop(4, 400));
    expect(cornerDrop(400, 400)).toBeCloseTo(cornerDrop(0, 400), 5);
  });
});

describe("surfaces", () => {
  const win = { id: 1, x: 100, y: 300, w: 400, h: 300, solid: false };
  const make = () => {
    const landed: number[] = [];
    const surfaces = createSurfaces({
      accumulation: 1,
      groundAt: () => 1000,
      landOnGround: (_x, area) => landed.push(area),
    });
    return { surfaces, landed };
  };

  test("a flake crossing a window's top edge lands on it", () => {
    const { surfaces } = make();
    surfaces.setWindows([win]);
    expect(surfaces.catchFlake(300, 295, 305, 1)).toBe(true);
    expect(surfaces.catchFlake(50, 295, 305, 1)).toBe(false);
  });

  test("a covered part of the edge catches nothing", () => {
    const { surfaces } = make();
    const above = { id: 2, x: 250, y: 100, w: 200, h: 400, solid: false };
    surfaces.setWindows([above, win]);
    expect(surfaces.catchFlake(300, 295, 305, 1)).toBe(false);
    expect(surfaces.catchFlake(150, 295, 305, 1)).toBe(true);
  });

  test("a maximized window holds no snow", () => {
    const { surfaces } = make();
    surfaces.setWindows([{ ...win, solid: true }]);
    expect(surfaces.catchFlake(300, 295, 305, 1)).toBe(false);
  });

  test("closing a window drops its snow to the ground", () => {
    const { surfaces, landed } = make();
    surfaces.setWindows([win]);
    for (let i = 0; i < 200; i++) surfaces.catchFlake(300, 295, 305, 5);
    surfaces.setWindows([]);
    for (let i = 0; i < 600; i++) surfaces.update(1, 0);
    expect(landed.length).toBeGreaterThan(0);
  });
});
