// Is a fullscreen app (video, game, presentation) in front on a display?

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FrontWindow {
  x: number;
  y: number;
  w: number;
  h: number;
  fullscreen: boolean;
}

/**
 * `windows` are listed topmost first. Only the frontmost window on the display counts:
 * a fullscreen app behind other windows isn't being watched.
 */
export function fullscreenInFront(windows: readonly FrontWindow[], display: Rect) {
  const front = windows.find((w) => {
    // the window belongs to the display its centre is on
    const cx = w.x + w.w / 2;
    const cy = w.y + w.h / 2;
    return cx >= display.x && cx < display.x + display.width && cy >= display.y && cy < display.y + display.height;
  });
  return front?.fullscreen ?? false;
}
