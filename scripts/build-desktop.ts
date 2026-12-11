// Builds the desktop app into dist/: Electron main, preload and the snow overlay.
import { rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });

const builds = await Promise.all([
  Bun.build({
    entrypoints: ["electron/main.ts"],
    outdir: "dist/electron",
    target: "node",
    format: "esm",
    external: ["electron"],
  }),
  Bun.build({
    entrypoints: ["electron/preload.ts"],
    outdir: "dist/electron",
    target: "node",
    // a sandboxed preload must be CommonJS
    format: "cjs",
    naming: "[name].cjs",
    external: ["electron"],
  }),
  Bun.build({
    entrypoints: ["src/overlay/overlay.html"],
    outdir: "dist/overlay",
    target: "browser",
    minify: true,
    // loaded over file://, so paths must be relative
    publicPath: "./",
  }),
]);

let ok = true;
for (const b of builds) {
  if (!b.success) {
    ok = false;
    for (const log of b.logs) console.error(log);
  }
}
if (!ok) process.exit(1);
console.log("✓ dist/ is ready");
