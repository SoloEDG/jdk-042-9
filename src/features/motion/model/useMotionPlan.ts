import { useMemo, useRef } from 'react';
import type { FlipRules, MotionShow } from '../../../shared/types';
import { combineIntervals, shapeCoverage, type Interval } from '../lib/coverage';
import { prepareShapes } from './shapes';
import { scheduleMotion, type MotionSchedule } from './schedule';

export interface MotionResult extends MotionSchedule {
  ideal: Interval[][];
  recomputed: string[];
  ms: number;
}

// 覆盖关系按形状缓存：修改一段曲线或关键帧只重算受影响的形状，
// 布尔合成与翻转调度每次都基于缓存的区间重算（开销极小）。
export function useMotionPlan(motion: MotionShow, rules: FlipRules, active: boolean): MotionResult | null {
  const cache = useRef(new Map<string, { key: string; cov: Interval[][] }>());
  return useMemo(() => {
    if (!active) return null;
    const t0 = performance.now();
    const runtimes = prepareShapes(motion);
    const perShape: Interval[][][] = [];
    const recomputed: string[] = [];
    for (const rt of runtimes) {
      const key = JSON.stringify([rt.shape, rt.path, motion.duration]);
      const hit = cache.current.get(rt.shape.id);
      if (hit && hit.key === key) { perShape.push(hit.cov); continue; }
      recomputed.push(rt.shape.name || rt.shape.id);
      const cov = shapeCoverage(rt, motion.duration);
      cache.current.set(rt.shape.id, { key, cov });
      perShape.push(cov);
    }
    const alive = new Set(motion.shapes.map(s => s.id));
    for (const id of [...cache.current.keys()]) if (!alive.has(id)) cache.current.delete(id);
    const ideal = combineIntervals(motion.shapes, perShape);
    const sched = scheduleMotion(ideal, motion, rules);
    return { ...sched, ideal, recomputed, ms: performance.now() - t0 };
  }, [motion, rules, active]);
}
