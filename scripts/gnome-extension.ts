// Installs the GNOME Shell extension that reports window positions to Winter Night
// (GNOME Wayland doesn't expose them any other way) and tries to enable it.
import { cp, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

if (process.platform !== "linux") {
  console.log("Only needed on Fedora (GNOME) — on Windows, windows are tracked automatically.");
  process.exit(0);
}

const src = path.join(import.meta.dir, "../assets/gnome-extension");
// metadata.json is the single source of truth for the extension's UUID
const { uuid: UUID } = (await Bun.file(path.join(src, "metadata.json")).json()) as { uuid: string };
const dest = path.join(os.homedir(), ".local/share/gnome-shell/extensions", UUID);

await mkdir(dest, { recursive: true });
await cp(src, dest, { recursive: true });
console.log(`✓ Extension copied to ${dest}`);

const enabled = await Bun.$`gnome-extensions enable ${UUID}`.nothrow().quiet();
if (enabled.exitCode === 0) {
  console.log("✓ Extension enabled.");
} else {
  console.log(`GNOME hasn't picked it up yet. Log out and back in, then run:\n  gnome-extensions enable ${UUID}`);
}
