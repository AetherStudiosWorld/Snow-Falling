// Starts the desktop app, or sends a command to the one already running.
// Works the same on Fedora Linux and Windows:
//   bun scripts/desktop.ts            — build and start
//   bun scripts/desktop.ts --play     — toggle snowman mode
//   bun scripts/desktop.ts --clear    — clear the snow
//   bun scripts/desktop.ts --toggle   — hide/show
//   bun scripts/desktop.ts --quit     — stop
import electronPath from "electron";

const IS_LINUX = process.platform === "linux";
const IS_WINDOWS = process.platform === "win32";

if (!IS_LINUX && !IS_WINDOWS) {
  console.error("Winter Night only supports Fedora Linux and Windows.");
  process.exit(1);
}

const flags = process.argv.slice(2);
const isCommand = flags.some((f) => ["--play", "--clear", "--toggle", "--quit"].includes(f));
const main = "dist/electron/main.js";

// starting (not just sending a command): build first
if (!isCommand || !(await Bun.file(main).exists())) {
  // the same Bun that runs this script, even when `bun` isn't on the PATH
  const build = Bun.spawnSync([process.execPath, "scripts/build-desktop.ts"], { stdout: "inherit", stderr: "inherit" });
  if (build.exitCode !== 0) process.exit(build.exitCode ?? 1);
}

const args: string[] = [];
// on GNOME Wayland a transparent always-on-top window only works through XWayland
if (IS_LINUX) args.push("--ozone-platform=x11");
args.push(main, ...flags);

const proc = Bun.spawn([electronPath as unknown as string, ...args], {
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});

// Ctrl+C stops the snow too
const stop = () => proc.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

process.exit(await proc.exited);
