import { CELL_COUNT, COLS, type MotionShape } from '../../../shared/types';
import { evalTransform, shapeRmax, shapeSdf, type RuntimeShape } from '../model/shapes';

export type Interval = [number, number];

// 圆片半径（格）：形状边缘擦过圆片即视为覆盖请求，而非要求盖住圆心。
export const COVER_MARGIN = 0.42;
const EPS = 0.0006;
const CHUNK = 0.25;

function scan(f: (t: number) => number, t0: number, t1: number, f0: number, f1: number, L: number, hits: Interval[]) {
  // Lipschitz 排除：若端点处距离都大于 L·Δt，则整段不可能触达 —— 否则继续细分，
  // 因此两次采样之间的一瞬擦过也不会被漏掉。
  if (Math.min(f0, f1) > L * (t1 - t0)) return;
  if (t1 - t0 <= EPS) {
    if (Math.min(f0, f1, f((t0 + t1) / 2)) <= 0) hits.push([t0, t1]);
    return;
  }
  const tm = (t0 + t1) / 2, fm = f(tm);
  scan(f, t0, tm, f0, fm, L, hits);
  scan(f, tm, t1, fm, f1, L, hits);
}

function mergeHits(hits: Interval[], T: number): Interval[] {
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: Interval[] = [];
  for (const [a, b] of hits) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + EPS * 2) last[1] = Math.max(last[1], b);
    else out.push([Math.max(0, a), Math.min(T, b)]);
  }
  return out.filter(([a, b]) => b - a > 1e-4);
}

export function shapeCoverage(rt: RuntimeShape, T: number): Interval[][] {
  const out: Interval[][] = Array.from({ length: CELL_COUNT }, () => []);
  const rmax = shapeRmax(rt.shape);
  // 估计形状表面点的最大速度：平移 + 转动 + 缩放，作为 Lipschitz 常数。
  const N = 640, dt = T / N;
  let maxV = 0, maxW = 0, maxS = 0, maxScale = 0.05;
  let prev = evalTransform(rt, 0);
  for (let i = 1; i <= N; i++) {
    const tr = evalTransform(rt, (T * i) / N);
    maxV = Math.max(maxV, Math.hypot(tr.cx - prev.cx, tr.cy - prev.cy) / dt);
    maxW = Math.max(maxW, Math.abs(tr.rot - prev.rot) / dt);
    maxS = Math.max(maxS, Math.abs(tr.scale - prev.scale) / dt);
    maxScale = Math.max(maxScale, tr.scale);
    prev = tr;
  }
  const L = (maxV + maxW * maxScale * rmax + maxS * rmax) * 1.25 + 0.2;
  // 宽相：把整场切成 0.25s 的块，每块求扫掠包围盒，圆片不在盒内则整块跳过。
  const nChunks = Math.max(1, Math.ceil(T / CHUNK));
  const boxes: { x0: number; y0: number; x1: number; y1: number; t0: number; t1: number }[] = [];
  for (let c = 0; c < nChunks; c++) {
    const t0 = (T * c) / nChunks, t1 = (T * (c + 1)) / nChunks;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k <= 4; k++) {
      const tr = evalTransform(rt, t0 + ((t1 - t0) * k) / 4);
      const reach = rmax * tr.scale + COVER_MARGIN;
      x0 = Math.min(x0, tr.cx - reach); x1 = Math.max(x1, tr.cx + reach);
      y0 = Math.min(y0, tr.cy - reach); y1 = Math.max(y1, tr.cy + reach);
    }
    const pad = (L * (t1 - t0)) / 4;
    boxes.push({ x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad, t0, t1 });
  }
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    const px = (cell % COLS) + 0.5, py = Math.floor(cell / COLS) + 0.5;
    const f = (t: number) => shapeSdf(rt.shape, evalTransform(rt, t), px, py) - COVER_MARGIN;
    const hits: Interval[] = [];
    for (const box of boxes) {
      if (px < box.x0 || px > box.x1 || py < box.y0 || py > box.y1) continue;
      scan(f, box.t0, box.t1, f(box.t0), f(box.t1), L, hits);
    }
    if (hits.length) out[cell] = mergeHits(hits, T);
  }
  return out;
}

function mergeAll(list: Interval[]): Interval[] {
  const sorted = list.filter(([a, b]) => b - a > 1e-9).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const out: Interval[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
export function unionIntervals(a: Interval[], b: Interval[]): Interval[] {
  return mergeAll([...a, ...b]);
}
export function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0]), hi = Math.min(a[i][1], b[j][1]);
    if (hi - lo > 1e-9) out.push([lo, hi]);
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return out;
}
export function subtractIntervals(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let j = 0;
  for (const [x0, y0] of a) {
    let x = x0;
    while (j < b.length && b[j][1] <= x) j++;
    let k = j;
    while (k < b.length && b[k][0] < y0) {
      if (b[k][0] > x) out.push([x, Math.min(y0, b[k][0])]);
      x = Math.max(x, b[k][1]);
      if (x >= y0) break;
      k++;
    }
    if (x < y0) out.push([x, y0]);
  }
  return out.filter(([a, b]) => b - a > 1e-9);
}

// 按形状的布尔运算（并 / 交 / 减）逐圆片合成理想覆盖区间；相减形状的洞口随其运动被逐时刻追踪。
export function combineIntervals(shapes: MotionShape[], perShape: Interval[][][]): Interval[][] {
  const out: Interval[][] = new Array(CELL_COUNT);
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    let acc: Interval[] = perShape.length ? perShape[0][cell] : [];
    for (let i = 1; i < shapes.length; i++) {
      const iv = perShape[i][cell];
      if (!iv.length && shapes[i].op !== 'intersect') continue;
      acc = shapes[i].op === 'union' ? unionIntervals(acc, iv)
        : shapes[i].op === 'intersect' ? intersectIntervals(acc, iv)
        : subtractIntervals(acc, iv);
    }
    out[cell] = acc;
  }
  return out;
}

export function coveredAt(intervals: Interval[], t: number): boolean {
  let lo = 0, hi = intervals.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (intervals[mid][1] < t) lo = mid + 1; else hi = mid;
  }
  const iv = intervals[lo];
  return !!iv && iv[0] <= t && t <= iv[1];
}
