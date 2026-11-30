import { COLS, type MotionShow } from '../../../shared/types';
import { CELL_PX, ORIGIN_X, ORIGIN_Y } from '../../patterns/lib/render';
import { evalTransform, prepareShapes } from '../model/shapes';

export interface OverlayOptions {
  showIdeal: boolean;
  mismatches: Map<number, 'missed' | 'extra'> | null;
  pinStatus: boolean[];
}

const OP_STYLE: Record<string, { stroke: string; fill: string }> = {
  union: { stroke: '#e5c65c', fill: 'rgba(229,198,92,0.10)' },
  intersect: { stroke: '#6fb7d4', fill: 'rgba(111,183,212,0.10)' },
  subtract: { stroke: '#e07a5f', fill: 'rgba(224,122,95,0.08)' },
};

// 在实际圆片之上叠加理想轮廓（按布尔运算着色）、误差圆片标记与锚点。
export function drawMotionOverlay(ctx: CanvasRenderingContext2D, motion: MotionShow, time: number, opts: OverlayOptions) {
  ctx.save();
  if (opts.showIdeal) {
    for (const rt of prepareShapes(motion)) {
      const tr = evalTransform(rt, time);
      const style = OP_STYLE[rt.shape.op];
      ctx.save();
      ctx.translate(ORIGIN_X + tr.cx * CELL_PX, ORIGIN_Y + tr.cy * CELL_PX);
      ctx.rotate(tr.rot);
      ctx.scale(tr.scale * CELL_PX, tr.scale * CELL_PX);
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = style.stroke;
      ctx.fillStyle = style.fill;
      if (rt.shape.op === 'subtract') ctx.setLineDash([0.22, 0.16]);
      const s = rt.shape;
      ctx.beginPath();
      if (s.kind === 'circle') {
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      } else if (s.kind === 'ring') {
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.moveTo(s.inner, 0);
        ctx.arc(0, 0, s.inner, 0, Math.PI * 2, true);
        ctx.fill('evenodd'); ctx.stroke();
      } else {
        const h = s.length / 2, w = s.width / 2;
        ctx.arc(h, 0, w, -Math.PI / 2, Math.PI / 2);
        ctx.arc(-h, 0, w, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.setLineDash([]);
  }
  if (opts.mismatches) {
    for (const [cell, kind] of opts.mismatches) {
      const x = ORIGIN_X + ((cell % COLS) + 0.5) * CELL_PX;
      const y = ORIGIN_Y + (Math.floor(cell / COLS) + 0.5) * CELL_PX;
      ctx.strokeStyle = kind === 'missed' ? '#d9553f' : '#d9a03f';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.stroke();
    }
  }
  motion.pins.forEach((pin, i) => {
    const x = ORIGIN_X + pin.x * CELL_PX, y = ORIGIN_Y + pin.y * CELL_PX;
    const kept = opts.pinStatus[i] !== false;
    ctx.strokeStyle = kept ? '#5b8c70' : '#c0392b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
    ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(x, y, Math.max(4, motion.deviation * CELL_PX), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = kept ? '#5b8c70' : '#c0392b';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${pin.time.toFixed(2)}s`, x + 9, y - 9);
  });
  ctx.restore();
}
