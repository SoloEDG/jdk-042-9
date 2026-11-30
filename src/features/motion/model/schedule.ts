import { CELL_COUNT, COLS, type FlipEvent, type FlipRules, type MotionShow, type PerformancePlan } from '../../../shared/types';
import { subtractIntervals, type Interval } from '../lib/coverage';

export interface ErrorSegment { cell: number; start: number; end: number; kind: 'missed' | 'extra' | 'shifted' }
export interface MotionStats {
  flips: number; peak: number; keptFlashes: number; dropped: number;
  pinsKept: number; pinsTotal: number; missedSec: number; extraSec: number; shiftedSec: number;
}
export interface MotionSchedule { plan: PerformancePlan; errors: ErrorSegment[]; stats: MotionStats; pinStatus: boolean[] }

interface Placed { cell: number; to: number; start: number; end: number; pin: boolean; gone?: boolean }
interface Want { cell: number; to: number; desired: number; earliest: number; latest: number; flash: boolean }

export function scheduleMotion(ideal: Interval[][], motion: MotionShow, rules: FlipRules): MotionSchedule {
  const T = motion.duration, D = rules.duration / 1000;
  const C = Math.max(1, Math.round(rules.capacity)), ST = rules.stagger / 1000;
  const dev = motion.deviation;
  const placed: Placed[] = [];
  const slots = Array(C).fill(0) as number[];
  let barrier = 0, keptFlashes = 0, dropped = 0;

  // —— 1. 由理想覆盖区间生成期望翻转：间隙小于一次翻转时长、落+起必然打架的先合并 ——
  const wants: Want[] = [];
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    const merged: Interval[] = [];
    for (const [a0, b0] of ideal[cell]) {
      const a = Math.max(0, Math.min(T, a0)), b = Math.max(0, Math.min(T, b0));
      if (b - a <= 1e-4) continue;
      const last = merged[merged.length - 1];
      if (last && a - last[1] < D) last[1] = b;
      else merged.push([a, b]);
    }
    for (const [a, b] of merged) {
      const onDesired = Math.max(0, a - D / 2);
      if (onDesired > T - D) { dropped++; continue; } // 已贴近终场，翻不完 —— 记入误差，不延长整场
      const flash = b - a < D; // 短闪：不丢弃，压缩为一次完整翻转（起后立刻落）
      wants.push({ cell, to: 1, desired: onDesired, earliest: Math.max(0, onDesired - 0.3), latest: Math.min(onDesired + 0.45, T - D), flash });
      if (b < T - D / 2) {
        const offDesired = Math.min(flash ? onDesired + D : b - D / 2, T - D);
        wants.push({ cell, to: 0, desired: offDesired, earliest: Math.max(0, offDesired - 0.3), latest: Math.min(offDesired + 0.6, T - D), flash });
      }
    }
  }
  wants.sort((a, b) => a.desired - b.desired);

  // —— 2. 单遍放置：并发 ≤ C、启动间隔 ≥ stagger；同一圆片上次翻转未停稳不得再翻（转动不可中断）——
  const lastPlaced = new Map<number, Placed>();
  function place(w: Want): number | null {
    const prev = lastPlaced.get(w.cell);
    if (prev && prev.to === w.to) return -1; // 目标面已到位，冗余请求直接跳过
    const earliest = Math.max(w.earliest, prev ? prev.end : 0);
    const base = Math.max(w.desired, earliest, barrier);
    let best = Infinity;
    for (let i = 0; i < C; i++) best = Math.min(best, Math.max(base, slots[i]));
    if (best > w.latest + 1e-9) return null;
    const i = slots.findIndex(v => v <= best + 1e-9);
    const flip: Placed = { cell: w.cell, to: w.to, start: best, end: best + D, pin: false };
    slots[i] = best + D;
    barrier = best + ST;
    placed.push(flip);
    lastPlaced.set(w.cell, flip);
    return best;
  }
  for (const w of wants) {
    const s = place(w);
    if (s === null) { if (w.to === 1) dropped++; continue; }
    if (s >= 0 && w.flash && w.to === 1) keptFlashes++;
  }

  // —— 3. 锚点：必须保住的经过时刻，允许在空间偏差内换用邻近圆片 ——
  const byCell: Placed[][] = Array.from({ length: CELL_COUNT }, () => []);
  const rebuild = () => {
    for (const list of byCell) list.length = 0;
    for (const p of placed) if (!p.gone) byCell[p.cell].push(p);
    for (const list of byCell) list.sort((a, b) => a.start - b.start);
  };
  const faceAt = (cell: number, t: number): number => {
    let face = 0;
    for (const p of byCell[cell]) {
      if (p.start + D / 2 <= t) face = p.to; else break;
    }
    return face;
  };
  const fitsExact = (s: number, ignore: Set<Placed>): boolean => {
    const bounds: { t: number; d: number }[] = [];
    for (const p of placed) {
      if (p.gone || ignore.has(p) || p.start >= s + D || p.end <= s) continue;
      bounds.push({ t: Math.max(p.start, s), d: 1 }, { t: Math.min(p.end, s + D), d: -1 });
    }
    bounds.sort((a, b) => a.t - b.t || a.d - b.d);
    let cur = 0, max = 0;
    for (const b of bounds) { cur += b.d; max = Math.max(max, cur); }
    return max < C;
  };
  rebuild();
  const pinStatus: boolean[] = [];
  motion.pins.forEach((pin, i) => {
    const candidates: number[] = [];
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      const dx = (cell % COLS) + 0.5 - pin.x, dy = Math.floor(cell / COLS) + 0.5 - pin.y;
      if (dx * dx + dy * dy <= (dev + 1e-9) * (dev + 1e-9)) candidates.push(cell);
    }
    candidates.sort((a, b) =>
      Math.hypot((a % COLS) + 0.5 - pin.x, Math.floor(a / COLS) + 0.5 - pin.y) -
      Math.hypot((b % COLS) + 0.5 - pin.x, Math.floor(b / COLS) + 0.5 - pin.y));
    let ok = candidates.some(cell => faceAt(cell, pin.time) === 1);
    if (!ok) {
      for (const cell of candidates) {
        const lo = Math.max(0, pin.time - D / 2 - 0.2), hi = Math.min(pin.time - D / 2 + 0.2, T - D);
        let done = false;
        for (let s = lo; s <= hi + 1e-9 && !done; s += 0.01) {
          const offStart = s + D + 0.15, hasOff = offStart <= T - D;
          const spanEnd = (hasOff ? offStart + D : s + D) + 1e-9;
          const victims = new Set<Placed>();
          let blocked = false;
          for (const p of byCell[cell]) {
            if (p.end > s - 1e-9 && p.start < spanEnd) {
              if (p.pin) { blocked = true; break; }
              victims.add(p);
            }
          }
          if (blocked || !fitsExact(s, victims) || (hasOff && !fitsExact(offStart, victims))) continue;
          for (const v of victims) v.gone = true;
          placed.push({ cell, to: 1, start: s, end: s + D, pin: true });
          if (hasOff) placed.push({ cell, to: 0, start: offStart, end: offStart + D, pin: true });
          rebuild();
          done = true;
        }
        if (done) { ok = true; break; }
      }
    }
    pinStatus[i] = ok;
  });

  // —— 4. 生成可执行事件（全部在终场前完成，不延长整场）——
  rebuild();
  placed.sort((a, b) => a.start - b.start);
  const events: FlipEvent[] = [];
  const face = new Array(CELL_COUNT).fill(0) as number[];
  for (const p of placed) {
    if (p.gone || face[p.cell] === p.to) continue;
    events.push({ cell: p.cell, from: face[p.cell], to: p.to, start: p.start, end: p.end, sceneId: 'motion' });
    face[p.cell] = p.to;
  }
  const boundaries = events.flatMap(e => [{ t: e.start, d: 1 }, { t: e.end, d: -1 }]).sort((a, b) => a.t - b.t || a.d - b.d);
  let peak = 0, active = 0;
  for (const b of boundaries) { active += b.d; peak = Math.max(peak, active); }
  const plan: PerformancePlan = {
    events,
    cues: [{ sceneId: 'motion', start: 0, settled: T, end: T, flips: events.length }],
    duration: T, peak,
  };

  // —— 5. 误差区段：理想覆盖与实际可见逐圆片对比；偏差范围内有替代亮起记为「偏差内」——
  const errors: ErrorSegment[] = [];
  let missedSec = 0, extraSec = 0, shiftedSec = 0;
  const offsets: number[] = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if ((dx || dy) && Math.hypot(dx, dy) <= dev + 1e-9) offsets.push(dy * COLS + dx);
  }
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    const actual: Interval[] = [];
    let cur: number | null = null;
    for (const p of byCell[cell]) {
      const commit = p.start + D / 2;
      if (p.to === 1 && cur === null) cur = commit;
      if (p.to === 0 && cur !== null) { actual.push([cur, commit]); cur = null; }
    }
    if (cur !== null) actual.push([cur, T]);
    const want = ideal[cell].map(([a, b]): Interval => [Math.max(0, a), Math.min(T, b)]).filter(([a, b]) => b - a > 1e-4);
    for (const [a, b] of subtractIntervals(want, actual)) {
      if (b - a < 1e-3) continue;
      const mid = (a + b) / 2;
      const shifted = offsets.some(off => {
        const n = cell + off;
        return n >= 0 && n < CELL_COUNT && Math.abs((n % COLS) - (cell % COLS)) <= 3 && faceAt(n, mid) === 1;
      });
      errors.push({ cell, start: a, end: b, kind: shifted ? 'shifted' : 'missed' });
      if (shifted) shiftedSec += b - a; else missedSec += b - a;
    }
    for (const [a, b] of subtractIntervals(actual, want)) {
      if (b - a < 1e-3) continue;
      errors.push({ cell, start: a, end: b, kind: 'extra' });
      extraSec += b - a;
    }
  }
  errors.sort((a, b) => a.start - b.start);
  return {
    plan, errors, pinStatus,
    stats: {
      flips: events.length, peak, keptFlashes, dropped,
      pinsKept: pinStatus.filter(Boolean).length, pinsTotal: pinStatus.length,
      missedSec, extraSec, shiftedSec,
    },
  };
}
