import { CELL_COUNT, COLS, ROWS, type MotionShow, type ShowDocument } from './types';

export function createMotion(): MotionShow {
  const T = 15;
  return {
    duration: T,
    deviation: 1.5,
    paths: [
      { id: 'path-comet', name: '掠屏弧线', closed: false, points: [{ x: -4, y: 8.5 }, { x: 7, y: 2.5 }, { x: 16, y: 6.5 }, { x: 25, y: 1.5 }, { x: 36, y: 5 }] },
      { id: 'path-halo', name: '回流线', closed: false, points: [{ x: 36, y: 9 }, { x: 24, y: 10.5 }, { x: 12, y: 9.5 }, { x: 4, y: 10.5 }, { x: -4, y: 8 }] },
      { id: 'path-blade', name: '斜穿线', closed: false, points: [{ x: 6, y: -3 }, { x: 16, y: 6 }, { x: 26, y: 15 }] },
      { id: 'path-bite', name: '咬口轨迹', closed: false, points: [{ x: -3, y: 3 }, { x: 10, y: 9 }, { x: 20, y: 2 }, { x: 30, y: 8 }, { x: 35, y: 4 }] },
    ],
    shapes: [
      { id: 'comet', name: '彗星', kind: 'circle', op: 'union', pathId: 'path-comet', radius: 1.7, inner: 0.5, length: 3, width: 0.5,
        tracks: { position: [{ t: 0, v: 0 }, { t: T, v: 1 }], scale: [{ t: 0, v: 1 }, { t: T / 2, v: 1.25 }, { t: T, v: 1 }], rotation: [{ t: 0, v: 0 }] } },
      { id: 'halo', name: '光环', kind: 'ring', op: 'union', pathId: 'path-halo', radius: 2.3, inner: 1.15, length: 3, width: 0.5,
        tracks: { position: [{ t: 0, v: 0 }, { t: T, v: 1 }], scale: [{ t: 0, v: 1 }], rotation: [{ t: 0, v: 0 }] } },
      { id: 'blade', name: '刻线', kind: 'segment', op: 'union', pathId: 'path-blade', radius: 1, inner: 0.5, length: 4.6, width: 0.5,
        tracks: { position: [{ t: 0, v: 0 }, { t: T / 3, v: 0.5 }, { t: (2 * T) / 3, v: 0.5 }, { t: T, v: 1 }], scale: [{ t: 0, v: 1 }], rotation: [{ t: 0, v: 0 }, { t: T, v: 360 }] } },
      { id: 'bite', name: '咬口', kind: 'circle', op: 'subtract', pathId: 'path-bite', radius: 1.0, inner: 0.5, length: 3, width: 0.5,
        tracks: { position: [{ t: 0, v: 0 }, { t: T, v: 1 }], scale: [{ t: 0, v: 1 }], rotation: [{ t: 0, v: 0 }] } },
    ],
    pins: [{ id: 'pin-1', time: T / 2, x: 16, y: 6.5 }],
  };
}

export function createDocument(): ShowDocument {
  const bars = Array.from({ length: CELL_COUNT }, (_, i) => {
    const x = i % COLS, y = Math.floor(i / COLS);
    return Number((x + y * 2) % 9 < 3 && y > 1 && y < ROWS - 2);
  });
  return {
    version: 1, title: '黄铜序曲', mode: 'scenes',
    scenes: [
      { id: 'opening', name: '开场 · 斜向涟漪', cells: bars, hold: 1.2 },
      { id: 'signal', name: '信号 · 矩形回声', cells: Array.from({ length: CELL_COUNT }, (_, i) => {
        const x = i % COLS, y = Math.floor(i / COLS);
        return Number(x > 4 && x < 27 && y > 1 && y < 10 && (x < 7 || x > 24 || y < 4 || y > 7));
      }), hold: 1.4 },
      { id: 'close', name: '谢幕 · 全屏脉冲', cells: Array(CELL_COUNT).fill(1), hold: 1.0 },
    ],
    rules: { order: 'radial', capacity: 18, duration: 180, stagger: 12 },
    sound: { enabled: true, volume: 0.32, tone: 0.55, spread: 0.8 },
    motion: createMotion(),
  };
}
