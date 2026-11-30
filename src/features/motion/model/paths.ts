import type { MotionPath } from '../../../shared/types';

interface Pt { x: number; y: number }

function catmull(p0: Pt, p1: Pt, p2: Pt, p3: Pt, u: number): Pt {
  const u2 = u * u, u3 = u2 * u;
  const blend = (a: number, b: number, c: number, d: number) =>
    0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
  return { x: blend(p0.x, p1.x, p2.x, p3.x), y: blend(p0.y, p1.y, p2.y, p3.y) };
}

export function pathPosition(path: MotionPath, u: number): Pt {
  const pts = path.points, n = pts.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n === 1) return { x: pts[0].x, y: pts[0].y };
  const uu = Math.min(1, Math.max(0, u));
  if (path.closed && n >= 3) {
    const seg = uu * n, i = Math.floor(seg) % n, f = seg - Math.floor(seg);
    return catmull(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n], f);
  }
  const seg = uu * (n - 1), i = Math.min(n - 2, Math.floor(seg)), f = seg - i;
  return catmull(pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)], f);
}
