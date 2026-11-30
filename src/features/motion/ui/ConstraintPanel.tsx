import type { MotionShow } from '../../../shared/types';
import type { MotionResult } from '../model/useMotionPlan';

interface Props {
  motion: MotionShow;
  result: MotionResult;
  disabled: boolean;
  time: number;
  anchor: () => { x: number; y: number } | null;
  onChange: (motion: MotionShow) => void;
  onSeek: (t: number) => void;
}

const num = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function ConstraintPanel({ motion, result, disabled, time, anchor, onChange, onSeek }: Props) {
  const { stats } = result;
  const editPin = (id: string, patch: Partial<{ time: number; x: number; y: number }>) =>
    onChange({ ...motion, pins: motion.pins.map(p => (p.id === id ? { ...p, ...patch } : p)) });
  return <section className="panel constraint-panel"><div className="panel-title"><h2>误差约束</h2><span className="mono">PINS</span></div>
    <fieldset disabled={disabled}>
      <label>动作时长 <output>{motion.duration.toFixed(1)} <small>s</small></output>
        <input type="range" min={2} max={30} step={0.5} value={motion.duration}
          onChange={e => onChange({ ...motion, duration: num(+e.target.value, 2, 30) })}/></label>
      <label>允许空间偏差 <output>{motion.deviation.toFixed(1)} <small>格</small></output>
        <input type="range" min={0} max={3} step={0.1} value={motion.deviation}
          onChange={e => onChange({ ...motion, deviation: num(+e.target.value, 0, 3) })}/></label>
      <div className="sub-label">必须保住的经过时刻</div>
      {motion.pins.map((pin, i) => <div className="pin-row" key={pin.id}>
        <span className={`pin-dot ${result.pinStatus[i] ? 'ok' : 'bad'}`} title={result.pinStatus[i] ? '已保住' : '未能安排'}/>
        <input aria-label="时刻" type="number" min={0} max={motion.duration} step={0.05} value={pin.time}
          onChange={e => editPin(pin.id, { time: num(+e.target.value, 0, motion.duration) })}/>
        <input aria-label="x" type="number" min={-2} max={34} step={0.5} value={pin.x}
          onChange={e => editPin(pin.id, { x: num(+e.target.value, -2, 34) })}/>
        <input aria-label="y" type="number" min={-2} max={14} step={0.5} value={pin.y}
          onChange={e => editPin(pin.id, { y: num(+e.target.value, -2, 14) })}/>
        <button aria-label="跳到此时刻" onClick={() => onSeek(pin.time)}>↗</button>
        <button aria-label="删除锚点" onClick={() => onChange({ ...motion, pins: motion.pins.filter(p => p.id !== pin.id) })}>×</button>
      </div>)}
      <button className="wide primary-outline" disabled={motion.pins.length >= 64} onClick={() => {
        const at = anchor() ?? { x: 16, y: 6 };
        onChange({ ...motion, pins: [...motion.pins, { id: crypto.randomUUID(), time: +time.toFixed(2), x: +at.x.toFixed(1), y: +at.y.toFixed(1) }] });
      }}>＋ 以当前时刻与形状位置钉住</button>
    </fieldset>
    <div className="stat-lines">
      <div>短闪保留 <b className="mono">{stats.keptFlashes}</b> · 无法安排 <b className="mono">{stats.dropped}</b></div>
      <div>锚点 <b className="mono">{stats.pinsKept}/{stats.pinsTotal}</b> · 峰值并发 <b className="mono">{stats.peak}</b></div>
      <div>漏显 <b className="mono">{stats.missedSec.toFixed(1)}</b> · 多显 <b className="mono">{stats.extraSec.toFixed(1)}</b> · 偏差内 <b className="mono">{stats.shiftedSec.toFixed(1)}</b> 圆片·秒</div>
      <div>重算：{result.recomputed.length ? result.recomputed.join('、') : '仅重排（覆盖缓存命中）'} · {result.ms.toFixed(0)} ms</div>
    </div>
    <p className="hint">锚点保证该时刻偏差范围内有圆片亮起；太短的覆盖会压缩成一次完整翻转而非丢弃，翻不完的进入误差区段，整场时长不延长。</p>
  </section>;
}
