// Caps the animation at a fixed rate on any screen refresh rate.
//
// Skipping "every frame that came too soon" only works on 120/240 Hz screens: on 75 Hz it
// keeps every other frame (37 fps), on 144 Hz every third (48 fps). Instead, frames are kept
// on a fixed time grid, so the ones that run are 1000/fps ms apart on average.

export function createFramePacer(fps = 60) {
  const interval = 1000 / fps;
  /** When the next frame is due (ms, requestAnimationFrame time) */
  let next = 0;

  return {
    interval,

    /** Should the frame at `now` run? */
    ready(now: number) {
      // 1 ms of slack: vsync timestamps jitter a little
      if (now < next - 1) return false;
      // stay on the grid; more than a frame behind (slow frame, pause) a new grid starts
      // from now instead of rushing to catch up
      next = (now - next > interval ? now : next) + interval;
      return true;
    },

    /** Starts over, e.g. after the animation was paused */
    reset(now: number) {
      next = now;
    },
  };
}
