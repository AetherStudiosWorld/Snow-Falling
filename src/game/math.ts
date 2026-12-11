export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Random number in [a, b) */
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
