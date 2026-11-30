import type { MotionPath, MotionShape, MotionShow } from '../../../shared/types';
import { evalTrack } from './keyframes';
import { pathPosition } from './paths';

export interface RuntimeShape { shape: MotionShape; path: MotionPath | null }
export interface Transform { cx: number; cy: number; rot: number; scale: number }

export function prepareShapes(motion: MotionShow): RuntimeShape[] {
  return motion.shapes.map(shape => ({ shape, path: motion.paths.find(p => p.id === shape.pathId) ?? null }));
}

export function evalTransform(rt: RuntimeShape, t: number): Transform {
  const u = evalTrack(rt.shape.tracks.position, t, 0);
  const pos = rt.path ? pathPosition(rt.path, u) : { x: 0, y: 0 };
  return {
    cx: pos.x, cy: pos.y,
    rot: evalTrack(rt.shape.tracks.rotation, t, 0) * Math.PI / 180,
    scale: Math.max(0.05, evalTrack(rt.shape.tracks.scale, t, 1)),
  };
}

export function shapeRmax(shape: MotionShape): number {
  if (shape.kind === 'segment') return shape.length / 2 + shape.width / 2;
  return shape.radius;
}

function sdfLocal(shape: MotionShape, lx: number, ly: number): number {
  if (shape.kind === 'circle') return Math.hypot(lx, ly) - shape.radius;
  if (shape.kind === 'ring') {
    const mid = (shape.radius + shape.inner) / 2, half = (shape.radius - shape.inner) / 2;
    return Math.abs(Math.hypot(lx, ly) - mid) - half;
  }
  const dx = Math.max(Math.abs(lx) - shape.length / 2, 0);
  return Math.hypot(dx, ly) - shape.width / 2;
}

export function shapeSdf(shape: MotionShape, tr: Transform, x: number, y: number): number {
  const c = Math.cos(tr.rot), s = Math.sin(tr.rot);
  const dx = x - tr.cx, dy = y - tr.cy;
  const lx = (dx * c + dy * s) / tr.scale;
  const ly = (-dx * s + dy * c) / tr.scale;
  return sdfLocal(shape, lx, ly) * tr.scale;
}

export function shapePositionAt(motion: MotionShow, shapeId: string, t: number): { x: number; y: number } | null {
  const rt = prepareShapes(motion).find(item => item.shape.id === shapeId);
  if (!rt) return null;
  const tr = evalTransform(rt, t);
  return { x: tr.cx, y: tr.cy };
}
