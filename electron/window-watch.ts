// Tracks other apps' windows so snow can land on them and fall off when they're shaken.
// Fedora (GNOME Wayland): the bundled GNOME Shell extension streams them over a socket.
// Windows: the Win32 API (EnumWindows + DWM frame bounds) from a PowerShell helper.
import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { screen } from "electron";

/** In screen coordinates (DIP), topmost window first */
export interface ScreenWindow {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Maximized or fullscreen: holds no snow, only hides windows behind it */
  solid: boolean;
  fullscreen: boolean;
}

/** [id, x, y, width, height, state]; state: 0 = normal, 1 = maximized, 2 = fullscreen */
type Row = [number, number, number, number, number, number];
type Listener = (windows: ScreenWindow[]) => void;
/** Cursor position (GNOME only; null = ask Electron) and which modifier keys are held */
export type InputListener = (input: { pointer: { x: number; y: number } | null; ctrl: boolean; alt: boolean }) => void;

/** Modifier bits, the same on both systems (Clutter's mask; the Win32 helper mimics it) */
const MOD_CTRL = 4;
const MOD_ALT = 8;

const toWindows = (rows: Row[]): ScreenWindow[] =>
  rows.map(([id, x, y, w, h, state]) => ({ id, x, y, w, h, solid: state > 0, fullscreen: state === 2 }));

/** Splits a stream into lines */
function lineReader(onLine: (line: string) => void) {
  let buf = "";
  return (chunk: Buffer | string) => {
    buf += chunk.toString();
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onLine(line);
    }
  };
}

// ---------- Fedora / GNOME ----------
export const GNOME_EXTENSION_UUID = "qishki-kecha-windows@qishkikecha.uz";

function watchGnome(onChange: Listener, onInput: InputListener) {
  const runtimeDir = process.env.XDG_RUNTIME_DIR ?? `/run/user/${process.getuid?.() ?? 1000}`;
  const socketPath = path.join(runtimeDir, "qishki-kecha-windows.sock");
  let socket: net.Socket | null = null;
  let stopped = false;
  let warned = false;
  let oldWarned = false;
  let retry: NodeJS.Timeout | undefined;

  const connect = () => {
    if (stopped) return;
    const s = net.createConnection(socketPath);
    socket = s;
    s.on("connect", () => {
      warned = false;
      console.log("🪟  Watching windows — snow will settle on them too");
    });
    s.on(
      "data",
      lineReader((line) => {
        try {
          const msg = JSON.parse(line) as Row[] | { w: Row[]; p: [number, number]; c?: number; m?: number };
          // older versions of the extension don't report the cursor or the modifier keys
          if (Array.isArray(msg) || msg.m === undefined) {
            onChange(toWindows(Array.isArray(msg) ? msg : msg.w));
            if (!oldWarned) {
              oldWarned = true;
              console.log("The GNOME extension is outdated: run bun run snow:gnome, then log out and back in, so the controls work (hold Alt for the toolbar, Ctrl to play with the snow).");
            }
          } else {
            onChange(toWindows(msg.w));
            onInput({ pointer: { x: msg.p[0], y: msg.p[1] }, ctrl: (msg.m & MOD_CTRL) !== 0, alt: (msg.m & MOD_ALT) !== 0 });
          }
        } catch {
          // malformed line — wait for the next one
        }
      }),
    );
    s.on("error", () => {
      if (!warned) {
        warned = true;
        console.log(
          `Snow on windows needs the GNOME extension: bun run snow:gnome, then log out and back in and run gnome-extensions enable ${GNOME_EXTENSION_UUID}`,
        );
      }
    });
    s.on("close", () => {
      socket = null;
      onChange([]);
      if (!stopped) retry = setTimeout(connect, 3000);
    });
  };
  connect();

  return () => {
    stopped = true;
    clearTimeout(retry);
    socket?.destroy();
  };
}

// ---------- Windows ----------
const WIN32_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class WinterNight {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);

  // Per-monitor DPI awareness: real pixel coordinates on every monitor, even when their
  // scaling differs (system-aware mode would report wrong positions on the other monitors).
  // Falls back to system-aware on Windows 10 before 1703.
  public static void EnableDpiAwareness() {
    try {
      if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; // PER_MONITOR_AWARE_V2
    } catch (EntryPointNotFoundException) {
    }
    SetProcessDPIAware();
  }

  public static string Snapshot(uint self) {
    int mods = ((GetAsyncKeyState(0x11) & 0x8000) != 0 ? 4 : 0) | ((GetAsyncKeyState(0x12) & 0x8000) != 0 ? 8 : 0);
    var sb = new StringBuilder("{\"m\":");
    sb.Append(mods).Append(",\"w\":[");
    bool first = true;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || IsIconic(h) || GetWindowTextLength(h) == 0) return true;
      if ((GetWindowLong(h, -20) & 0x80) != 0) return true;          // WS_EX_TOOLWINDOW
      int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);     // DWMWA_CLOAKED
      if (cloaked != 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == self) return true;
      RECT r;
      if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;  // DWMWA_EXTENDED_FRAME_BOUNDS
      if (r.R - r.L < 60 || r.B - r.T < 40) return true;
      int solid = IsZoomed(h) ? 1 : 0;
      var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
      if (GetMonitorInfo(MonitorFromWindow(h, 2), ref mi) &&
          r.L <= mi.rcMonitor.L && r.T <= mi.rcMonitor.T && r.R >= mi.rcMonitor.R && r.B >= mi.rcMonitor.B) {
        // no title bar (WS_CAPTION): fullscreen. With one it's maximized over an auto-hidden taskbar.
        // Click-through layers (WS_EX_TRANSPARENT), such as a graphics driver's overlay, don't count.
        bool caption = (GetWindowLong(h, -16) & 0xC00000) == 0xC00000;
        bool clickThrough = (GetWindowLong(h, -20) & 0x20) != 0;
        solid = caption || clickThrough ? 1 : 2;
      }
      if (!first) sb.Append(',');
      first = false;
      sb.Append('[').Append(h.ToInt64()).Append(',').Append(r.L).Append(',').Append(r.T).Append(',')
        .Append(r.R - r.L).Append(',').Append(r.B - r.T).Append(',').Append(solid).Append(']');
      return true;
    }, IntPtr.Zero);
    return sb.Append("]}").ToString();
  }
}
"@
[WinterNight]::EnableDpiAwareness()
$self = [uint32]$env:QK_OWNER_PID
$last = ''
$n = 0
while ($true) {
  $s = [WinterNight]::Snapshot($self)
  if ($s -ne $last) { [Console]::Out.WriteLine($s); [Console]::Out.Flush(); $last = $s }
  Start-Sleep -Milliseconds 33
  # exit together with the app
  if ((++$n % 60) -eq 0 -and -not (Get-Process -Id $self -ErrorAction SilentlyContinue)) { exit }
}
`;

function watchWin32(onChange: Listener, onInput: InputListener) {
  let child: ChildProcess | null = null;
  let stopped = false;
  let retry: NodeJS.Timeout | undefined;

  const start = () => {
    if (stopped) return;
    const encoded = Buffer.from(WIN32_SCRIPT, "utf16le").toString("base64");
    const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
      env: { ...process.env, QK_OWNER_PID: String(process.pid) },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child = p;
    p.stdout?.on(
      "data",
      lineReader((line) => {
        try {
          const msg = JSON.parse(line) as { w: Row[]; m: number };
          onInput({ pointer: null, ctrl: (msg.m & MOD_CTRL) !== 0, alt: (msg.m & MOD_ALT) !== 0 });
          // Win32 reports physical pixels, Electron works in DIP
          onChange(
            toWindows(msg.w).map((w) => {
              const r = screen.screenToDipRect(null, { x: w.x, y: w.y, width: w.w, height: w.h });
              return { ...w, x: r.x, y: r.y, w: r.width, h: r.height };
            }),
          );
        } catch {
          // malformed line
        }
      }),
    );
    p.stderr?.on("data", (d) => console.error(`[windows] ${String(d).trim()}`));
    p.on("exit", () => {
      child = null;
      onChange([]);
      if (!stopped) retry = setTimeout(start, 5000);
    });
    p.on("error", () => {
      // no PowerShell — run without window tracking
      stopped = true;
    });
  };
  start();

  return () => {
    stopped = true;
    clearTimeout(retry);
    child?.kill();
  };
}

/**
 * Starts watching windows; returns a function that stops it.
 * Also reports the held modifier keys, and on GNOME the cursor, which XWayland can't see over Wayland windows.
 */
export function watchWindows(onChange: Listener, onInput: InputListener): () => void {
  if (process.platform === "win32") return watchWin32(onChange, onInput);
  if (process.platform === "linux") return watchGnome(onChange, onInput);
  return () => {};
}
