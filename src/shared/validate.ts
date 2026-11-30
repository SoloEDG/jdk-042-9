import { CELL_COUNT, type MotionShow, type ShowDocument } from './types';
import { createMotion } from './defaults';

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
const KINDS = ['circle', 'ring', 'segment'];
const OPS = ['union', 'intersect', 'subtract'];
const TRACKS = ['position', 'scale', 'rotation'] as const;

function validateMotion(value: unknown): MotionShow {
  const at = (path: string, msg: string) => new Error(`几何动作 · ${path}：${msg}`);
  if (!value || typeof value !== 'object') throw at('motion', '数据缺失或格式错误。');
  const data = value as MotionShow;
  if (!inRange(data.duration, 2, 60)) throw at('motion.duration', '演出时长需为 2–60 秒。');
  if (!inRange(data.deviation, 0, 3)) throw at('motion.deviation', '允许的空间偏差需为 0–3 格。');
  if (!Array.isArray(data.paths) || data.paths.length > 24) throw at('motion.paths', '路径数量需在 0–24 之间。');
  const pathIds = new Set<string>();
  data.paths.forEach((path, i) => {
    const where = `motion.paths[${i}]「${path && typeof path.name === 'string' ? path.name : '?'}」`;
    if (!path || typeof path.id !== 'string' || !path.id || pathIds.has(path.id)) throw at(`motion.paths[${i}].id`, '路径标识重复或缺失。');
    pathIds.add(path.id);
    if (typeof path.name !== 'string' || path.name.length > 40) throw at(where, '路径名称无效。');
    if (typeof path.closed !== 'boolean') throw at(where, '闭合标记缺失。');
    if (!Array.isArray(path.points) || path.points.length < 2 || path.points.length > 64) throw at(`${where}.points`, '需要 2–64 个控制点。');
    if (path.closed && path.points.length < 3) throw at(`${where}.points`, '闭合路径至少需要 3 个控制点。');
    path.points.forEach((point, j) => {
      if (!point || !inRange(point.x, -8, 40) || !inRange(point.y, -8, 20)) throw at(`${where}.points[${j}]`, '控制点坐标需在 x -8…40、y -8…20 之间。');
    });
  });
  if (!Array.isArray(data.shapes) || data.shapes.length > 16) throw at('motion.shapes', '形状数量需在 0–16 之间。');
  const shapeIds = new Set<string>();
  data.shapes.forEach((shape, i) => {
    const where = `motion.shapes[${i}]「${shape && typeof shape.name === 'string' ? shape.name : '?'}」`;
    if (!shape || typeof shape.id !== 'string' || !shape.id || shapeIds.has(shape.id)) throw at(`motion.shapes[${i}].id`, '形状标识重复或缺失。');
    shapeIds.add(shape.id);
    if (typeof shape.name !== 'string' || shape.name.length > 40) throw at(where, '形状名称无效。');
    if (!KINDS.includes(shape.kind)) throw at(`${where}.kind`, `未知的形状类型 "${String(shape.kind)}"。`);
    if (!OPS.includes(shape.op)) throw at(`${where}.op`, `未知的布尔运算 "${String(shape.op)}"。`);
    if (typeof shape.pathId !== 'string' || !pathIds.has(shape.pathId)) throw at(`${where}.pathId`, `引用的路径 "${String(shape.pathId)}" 不存在。`);
    if (!inRange(shape.radius, 0.2, 6)) throw at(`${where}.radius`, '半径需为 0.2–6 格。');
    if (shape.kind === 'ring' && !inRange(shape.inner, 0.1, shape.radius - 0.05)) throw at(`${where}.inner`, '孔径需至少 0.1 格且小于外径。');
    if (!inRange(shape.length, 0.2, 14) || !inRange(shape.width, 0.1, 2)) throw at(`${where}.length`, '线段长度需为 0.2–14 格、粗细 0.1–2 格。');
    if (!shape.tracks || typeof shape.tracks !== 'object') throw at(`${where}.tracks`, '缺少关键帧轨道。');
    for (const track of TRACKS) {
      const keys = shape.tracks[track];
      if (!Array.isArray(keys) || keys.length > 64) throw at(`${where}.tracks.${track}`, '关键帧数量需在 0–64 之间。');
      let prev = -1;
      keys.forEach((key, j) => {
        if (!key || !inRange(key.t, 0, data.duration) || key.t < prev) throw at(`${where}.tracks.${track}[${j}].t`, `时刻需在 0–${data.duration}s 内递增。`);
        prev = key.t;
        const ok = track === 'position' ? inRange(key.v, 0, 1) : track === 'scale' ? inRange(key.v, 0.2, 3) : inRange(key.v, -720, 720);
        if (!ok) throw at(`${where}.tracks.${track}[${j}].v`, track === 'position' ? '位置需在 0–1 之间。' : track === 'scale' ? '缩放需在 0.2–3 之间。' : '转动需在 ±720° 之间。');
      });
    }
  });
  if (!Array.isArray(data.pins) || data.pins.length > 64) throw at('motion.pins', '锚点数量需在 0–64 之间。');
  const pinIds = new Set<string>();
  data.pins.forEach((pin, i) => {
    if (!pin || typeof pin.id !== 'string' || !pin.id || pinIds.has(pin.id)) throw at(`motion.pins[${i}].id`, '锚点标识重复或缺失。');
    pinIds.add(pin.id);
    if (!inRange(pin.time, 0, data.duration)) throw at(`motion.pins[${i}].time`, '锚点时刻需落在演出时长内。');
    if (!inRange(pin.x, -2, 34) || !inRange(pin.y, -2, 14)) throw at(`motion.pins[${i}]`, '锚点坐标需在屏幕附近（x -2…34、y -2…14）。');
  });
  const out = structuredClone(data);
  if (out.shapes[0] && out.shapes[0].op !== 'union') out.shapes[0].op = 'union';
  return out;
}

export function validateDocument(value: unknown): ShowDocument {
  if (!value || typeof value !== 'object') throw new Error('请选择有效的演出文件。');
  const data = value as ShowDocument;
  if (data.version !== 1) throw new Error('这份演出文件的版本暂不支持。');
  if (typeof data.title !== 'string' || data.title.length > 80) throw new Error('演出名称无效。');
  if (!Array.isArray(data.scenes) || !data.scenes.length || data.scenes.length > 12) throw new Error('演出需要 1–12 个场景。');
  const ids = new Set<string>();
  for (const scene of data.scenes) {
    if (!scene || typeof scene.id !== 'string' || !scene.id || ids.has(scene.id)) throw new Error('场景标识重复或缺失。');
    ids.add(scene.id);
    if (typeof scene.name !== 'string' || scene.name.length > 80 || !inRange(scene.hold, 0.2, 5)) throw new Error('场景名称或驻留时间无效。');
    if (!Array.isArray(scene.cells) || scene.cells.length !== CELL_COUNT || !scene.cells.every(v => v === 0 || v === 1)) throw new Error('点阵数据需要完整的 32 × 12 个二值圆片。');
  }
  const r = data.rules, s = data.sound;
  if (!r || !['rows','columns','radial','scatter'].includes(r.order) || !inRange(r.capacity,1,48) || !Number.isInteger(r.capacity) || !inRange(r.duration,80,400) || !inRange(r.stagger,0,40)) throw new Error('翻转规则超出支持范围。');
  if (!s || typeof s.enabled !== 'boolean' || !inRange(s.volume,0,1) || !inRange(s.tone,0,1) || !inRange(s.spread,0,1)) throw new Error('声场参数无效。');
  if (data.mode !== undefined && data.mode !== 'scenes' && data.mode !== 'motion') throw new Error('演出模式无效（mode）。');
  const out = structuredClone(data);
  out.mode ??= 'scenes';
  out.motion = data.motion === undefined ? createMotion() : validateMotion(data.motion);
  return out;
}
