import type { TrackKey } from '../../../shared/types';

export function evalTrack(keys: TrackKey[], t: number, fallback: number): number {
  if (!keys.length) return fallback;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0, hi = keys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = keys[lo], b = keys[hi];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const s = u * u * (3 - 2 * u);
  return a.v + (b.v - a.v) * s;
}
