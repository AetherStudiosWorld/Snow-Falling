// Exposes only the events the overlay needs to the renderer.
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("snowBridge", {
  onPointer(cb: (p: { x: number; y: number; ctrl: boolean; alt: boolean } | null) => void) {
    ipcRenderer.on("snow:pointer", (_e, p) => cb(p));
  },
  onToggle(cb: (visible: boolean) => void) {
    ipcRenderer.on("snow:toggle", (_e, v: boolean) => cb(v));
  },
  onPlay(cb: (play: boolean) => void) {
    ipcRenderer.on("snow:play", (_e, v: boolean) => cb(v));
  },
  onWindows(cb: (windows: { id: number; x: number; y: number; w: number; h: number; solid: boolean }[]) => void) {
    ipcRenderer.on("snow:windows", (_e, list) => cb(list));
  },
  onSeason(cb: (season: string) => void) {
    ipcRenderer.on("snow:season", (_e, s: string) => cb(s));
  },
  setSeason(season: string) {
    ipcRenderer.send("snow:set-season", season);
  },
  onIntensity(cb: (intensity: string) => void) {
    ipcRenderer.on("snow:intensity", (_e, i: string) => cb(i));
  },
  setIntensity(intensity: string) {
    ipcRenderer.send("snow:set-intensity", intensity);
  },
  onClear(cb: () => void) {
    ipcRenderer.on("snow:clear", () => cb());
  },
  /** Ask the main process to catch (true) or pass through (false) the mouse */
  setCapture(capture: boolean) {
    ipcRenderer.send("snow:capture", capture);
  },
  exitPlay() {
    ipcRenderer.send("snow:exit-play");
  },
});
