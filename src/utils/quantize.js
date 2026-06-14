// ─── Duration map: dur_token → beats (quarter note = 1 beat) ─────────────────
export const DURATION_MAP = [
  0.125, // 0 = 32nd
  0.25,  // 1 = 16th
  0.3125,// 2 = dotted 16th
  0.5,   // 3 = 8th
  0.75,  // 4 = dotted 8th
  1.0,   // 5 = quarter
  1.5,   // 6 = dotted quarter
  2.0,   // 7 = half
  3.0,   // 8 = dotted half
  4.0,   // 9 = whole
];

export const DIV_VALUES = {
  "1/32": 0.125,
  "1/16": 0.25,
  "1/8":  0.5,
  "1/4":  1.0,
  "1/2":  2.0,
  "1/1":  4.0,
};

export const DIVISIONS = ["1/32","1/16","1/8","1/4","1/2","1/1"];

// Snap beats to nearest multiple of division
export function snapToDiv(beats, div) {
  const d = DIV_VALUES[div];
  return Math.max(0, Math.round(beats / d) * d);
}

// Beats → nearest dur_token
export function beatsToDurToken(beats) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < DURATION_MAP.length; i++) {
    const dist = Math.abs(DURATION_MAP[i] - beats);
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  return best;
}

// dur_token → beats
export function durTokenToBeats(token) {
  return DURATION_MAP[Math.min(token, DURATION_MAP.length - 1)] ?? 1.0;
}

export const BEAT_W  = 80;  // px per beat
export const ROW_H   = 18;  // px per pitch row

export function beatsToPx(beats) { return beats * BEAT_W; }
export function pxToBeats(px)    { return px / BEAT_W; }
