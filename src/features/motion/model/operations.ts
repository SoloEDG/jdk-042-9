import type { MotionPath, MotionShape, MotionShow, ShapeKind, TrackKey } from '../../../shared/types';

const uid = () => crypto.randomUUID();

export function newShape(kind: ShapeKind, pathId: string, T: number): MotionShape {
  return {
    id: uid(), name: kind === 'circle' ? '新圆' : kind === 'ring' ? '新环' : '新线段',
    kind, op: 'union', pathId,
    radius: kind === 'ring' ? 2 : 1.5, inner: 1, length: 4, width: 0.5,
    tracks: {
      position: [{ t: 0, v: 0 }, { t: T, v: 1 }],
      scale: [{ t: 0, v: 1 }],
      rotation: [{ t: 0, v: 0 }],
    },
  };
}

export function addShape(motion: MotionShow, kind: ShapeKind): { next: MotionShow; id: string } {
  const pathId = motion.paths[0]?.id ?? '';
  const shape = newShape(kind, pathId, motion.duration);
  return { next: { ...motion, shapes: [...motion.shapes, shape] }, id: shape.id };
}

export function updateShape(motion: MotionShow, id: string, patch: Partial<MotionShape>): MotionShow {
  return { ...motion, shapes: motion.shapes.map(s => (s.id === id ? { ...s, ...patch } : s)) };
}

export function removeShape(motion: MotionShow, id: string): MotionShow {
  return { ...motion, shapes: motion.shapes.filter(s => s.id !== id) };
}

export function addPath(motion: MotionShow): { next: MotionShow; id: string } {
  const path: MotionPath = { id: uid(), name: `路径 ${motion.paths.length + 1}`, closed: false, points: [{ x: 6, y: 6 }, { x: 26, y: 6 }] };
  return { next: { ...motion, paths: [...motion.paths, path] }, id: path.id };
}

export function updatePath(motion: MotionShow, id: string, patch: Partial<MotionPath>): MotionShow {
  return { ...motion, paths: motion.paths.map(p => (p.id === id ? { ...p, ...patch } : p)) };
}

export function pathUsedBy(motion: MotionShow, id: string): string[] {
  return motion.shapes.filter(s => s.pathId === id).map(s => s.name || s.id);
}

export function removePath(motion: MotionShow, id: string): MotionShow | null {
  if (pathUsedBy(motion, id).length) return null;
  return { ...motion, paths: motion.paths.filter(p => p.id !== id) };
}

type TrackName = keyof MotionShape['tracks'];

function editKeys(motion: MotionShow, shapeId: string, track: TrackName, edit: (keys: TrackKey[]) => TrackKey[]): MotionShow {
  return {
    ...motion,
    shapes: motion.shapes.map(s => s.id === shapeId
      ? { ...s, tracks: { ...s.tracks, [track]: edit(s.tracks[track]) } }
      : s),
  };
}

export function addKey(motion: MotionShow, shapeId: string, track: TrackName, key: TrackKey): MotionShow {
  return editKeys(motion, shapeId, track, keys => {
    const next = keys.filter(k => Math.abs(k.t - key.t) > 1e-6);
    next.push(key);
    return next.sort((a, b) => a.t - b.t);
  });
}

export function updateKey(motion: MotionShow, shapeId: string, track: TrackName, index: number, patch: Partial<TrackKey>): MotionShow {
  return editKeys(motion, shapeId, track, keys =>
    keys.map((k, i) => (i === index ? { ...k, ...patch } : k)).sort((a, b) => a.t - b.t));
}

export function removeKey(motion: MotionShow, shapeId: string, track: TrackName, index: number): MotionShow {
  return editKeys(motion, shapeId, track, keys => (keys.length <= 1 ? keys : keys.filter((_, i) => i !== index)));
}
