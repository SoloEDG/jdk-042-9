import { useEffect, useRef } from 'react';
import { COLS, type MotionShow } from '../../../shared/types';
import { formatTime } from '../../choreography';
import type { MotionResult } from '../model/useMotionPlan';

const W = 1160, H = 96, ML = 10, MR = 10;
const LANES = { missed: { y: 16, color: '#d9553f', label: '漏显' }, extra: { y: 34, color: '#d9a03f', label: '多显' }, shifted: { y: 52, color: '#7aa5b5', label: '偏差内' } } as const;

interface Props { motion: MotionShow; result: MotionResult; time: number; onSeek: (t: number) => void }

export function MotionTimeline({ motion, result, time, onSeek }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);
  const T = motion.duration;
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const x = (t: number) => ML + (t / T) * (W - ML - MR);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#eef3f2';
    ctx.fillRect(ML, 12, W - ML - MR, 56);
    ctx.font = '8.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (let s = 0; s <= T + 1e-6; s += 0.2) {
      const major = Math.abs(s - Math.round(s)) < 1e-6;
      ctx.strokeStyle = major ? '#b7c9cc' : '#d5dfe0';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x(s), major ? 12 : 62); ctx.lineTo(x(s), 68); ctx.stroke();
      if (major) { ctx.fillStyle = '#92a3a8'; ctx.fillText(`${Math.round(s)}s`, x(s), 78); }
    }
    for (const seg of result.errors) {
      const lane = LANES[seg.kind];
      ctx.fillStyle = lane.color;
      ctx.fillRect(x(seg.start), lane.y, Math.max(1.2, x(seg.end) - x(seg.start)), 12);
    }
    motion.pins.forEach((pin, i) => {
      const kept = result.pinStatus[i] !== false;
      ctx.fillStyle = kept ? '#5b8c70' : '#c0392b';
      const px = x(pin.time);
      ctx.beginPath(); ctx.moveTo(px, 82); ctx.lineTo(px - 4, 90); ctx.lineTo(px + 4, 90); ctx.closePath(); ctx.fill();
    });
    ctx.strokeStyle = '#244c60';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(time), 8); ctx.lineTo(x(time), 92); ctx.stroke();
    ctx.fillStyle = '#244c60';
    ctx.beginPath(); ctx.arc(x(time), 8, 3, 0, Math.PI * 2); ctx.fill();
  }, [result, time, motion, T]);
  const seekFrom = (clientX: number, el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    onSeek(Math.min(T, Math.max(0, ((px - ML) / (W - ML - MR)) * T)));
  };
  const top = [...result.errors].sort((a, b) => (b.end - b.start) - (a.end - a.start)).slice(0, 6);
  const { stats } = result;
  return <section className="panel timeline motion-timeline"><div className="panel-title"><h2>误差区段 <span className="mono">/ {result.errors.length} SEGMENTS</span></h2>
    <span className="mono timeline-clock">{formatTime(time)}</span></div>
    <canvas ref={canvas} width={W} height={H} aria-label="误差区段时间线，点击或拖动跳转"
      onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); seekFrom(e.clientX, e.currentTarget); }}
      onPointerMove={e => { if (dragging.current) seekFrom(e.clientX, e.currentTarget); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}/>
    <div className="lane-legend">
      {Object.entries(LANES).map(([k, l]) => <span key={k}><i style={{ background: l.color }}/>{l.label}</span>)}
      <span><i className="pin-legend"/>锚点</span>
    </div>
    <div className="chip-row">
      <span className="chip">翻转 <b>{stats.flips}</b></span>
      <span className="chip">峰值并发 <b>{stats.peak}</b></span>
      <span className="chip">短闪保留 <b>{stats.keptFlashes}</b></span>
      <span className="chip">无法安排 <b>{stats.dropped}</b></span>
      <span className="chip">锚点 <b>{stats.pinsKept}/{stats.pinsTotal}</b></span>
      <span className="chip">漏显 <b>{stats.missedSec.toFixed(1)}</b> 片·秒</span>
      <span className="chip">多显 <b>{stats.extraSec.toFixed(1)}</b> 片·秒</span>
      <span className="chip">偏差内 <b>{stats.shiftedSec.toFixed(1)}</b> 片·秒</span>
    </div>
    {top.length > 0 && <div className="err-list">
      {top.map((seg, i) => <button key={i} onClick={() => onSeek(seg.start)}>
        <span>{seg.start.toFixed(2)}–{seg.end.toFixed(2)}s · 圆片 ({seg.cell % COLS},{Math.floor(seg.cell / COLS)})</span>
        <span style={{ color: LANES[seg.kind].color }}>{LANES[seg.kind].label}</span>
      </button>)}
    </div>}
  </section>;
}
