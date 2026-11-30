import { useState } from 'react';
import type { BoolOp, MotionShape, MotionShow, ShapeKind, TrackKey } from '../../../shared/types';
import { evalTrack } from '../model/keyframes';
import {
  addKey, addPath, addShape, pathUsedBy, removeKey, removePath, removeShape,
  updateKey, updatePath, updateShape,
} from '../model/operations';

const KIND_LABELS: Record<ShapeKind, string> = { circle: '圆', ring: '带孔环', segment: '线段' };
const OP_LABELS: Record<BoolOp, string> = { union: '并集', intersect: '交集', subtract: '相减' };
const TRACK_META = {
  position: { label: '位置 u（沿路径）', min: 0, max: 1, step: 0.01, fallback: 0 },
  scale: { label: '缩放', min: 0.2, max: 3, step: 0.05, fallback: 1 },
  rotation: { label: '转动 °', min: -720, max: 720, step: 5, fallback: 0 },
} as const;

interface Props {
  motion: MotionShow;
  selectedId: string;
  disabled: boolean;
  time: number;
  onSelect: (id: string) => void;
  onChange: (motion: MotionShow) => void;
}

function TrackEditor({ shape, track, motion, disabled, time, onChange }: {
  shape: MotionShape; track: keyof typeof TRACK_META; motion: MotionShow;
  disabled: boolean; time: number; onChange: (m: MotionShow) => void;
}) {
  const meta = TRACK_META[track];
  const keys = shape.tracks[track];
  const clampKey = (k: TrackKey): TrackKey => ({
    t: Math.min(motion.duration, Math.max(0, +k.t.toFixed(2))),
    v: Math.min(meta.max, Math.max(meta.min, +k.v.toFixed(3))),
  });
  return <div className="track-block">
    <span>{meta.label}<button className="mini-btn add-key" disabled={disabled}
      onClick={() => onChange(addKey(motion, shape.id, track, clampKey({ t: time, v: evalTrack(keys, time, meta.fallback) })))}>＋@当前</button></span>
    {keys.map((k, i) => <div className="key-row" key={i}>
      <input aria-label="时刻" type="number" min={0} max={motion.duration} step={0.1} value={k.t} disabled={disabled}
        onChange={e => onChange(updateKey(motion, shape.id, track, i, clampKey({ t: +e.target.value, v: k.v })))}/>
      <input aria-label="数值" type="number" min={meta.min} max={meta.max} step={meta.step} value={k.v} disabled={disabled}
        onChange={e => onChange(updateKey(motion, shape.id, track, i, clampKey({ t: k.t, v: +e.target.value })))}/>
      <button aria-label="删除关键帧" disabled={disabled || keys.length <= 1}
        onClick={() => onChange(removeKey(motion, shape.id, track, i))}>×</button>
    </div>)}
  </div>;
}

export function MotionPanel({ motion, selectedId, disabled, time, onSelect, onChange }: Props) {
  const [editPathId, setEditPathId] = useState('');
  const shape = motion.shapes.find(s => s.id === selectedId) ?? motion.shapes[0];
  const editPath = motion.paths.find(p => p.id === editPathId)
    ?? motion.paths.find(p => p.id === shape?.pathId)
    ?? motion.paths[0];
  const usedBy = editPath ? pathUsedBy(motion, editPath.id) : [];
  const num = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  return <section className="panel motion-panel"><div className="panel-title"><h2>几何动作</h2><span className="mono">CURVES</span></div>
    <div className="shape-list">
      {motion.shapes.map((s, i) => <button key={s.id} className={`shape-row ${shape && s.id === shape.id ? 'selected' : ''}`}
        disabled={disabled} onClick={() => onSelect(s.id)}>
        <span className="shape-kind">{KIND_LABELS[s.kind]}</span><span className="shape-name">{s.name}</span>
        <span className="op-badge">{i === 0 ? '基底' : OP_LABELS[s.op]}</span>
      </button>)}
      {!motion.shapes.length && <p className="hint">还没有形状，添加一个开始编排。</p>}
    </div>
    <div className="add-row">
      {(['circle', 'ring', 'segment'] as ShapeKind[]).map(kind => <button key={kind} className="mini-btn" disabled={disabled || !motion.paths.length || motion.shapes.length >= 16}
        onClick={() => { const r = addShape(motion, kind); onChange(r.next); onSelect(r.id); }}>＋{KIND_LABELS[kind]}</button>)}
    </div>
    {shape && <fieldset disabled={disabled}>
      <div className="sub-label">形状「{shape.name}」</div>
      <label>名称<input value={shape.name} maxLength={40} onChange={e => onChange(updateShape(motion, shape.id, { name: e.target.value }))}/></label>
      <div className="field-grid">
        <label>类型<select value={shape.kind} onChange={e => onChange(updateShape(motion, shape.id, { kind: e.target.value as ShapeKind }))}>
          {Object.entries(KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
        <label>布尔<select value={shape.op} disabled={motion.shapes[0]?.id === shape.id}
          onChange={e => onChange(updateShape(motion, shape.id, { op: e.target.value as BoolOp }))}>
          {Object.entries(OP_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      </div>
      <label>沿路径<select value={shape.pathId} onChange={e => onChange(updateShape(motion, shape.id, { pathId: e.target.value }))}>
        {motion.paths.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <div className="field-grid">
        {(shape.kind === 'circle' || shape.kind === 'ring') && <label>{shape.kind === 'ring' ? '外径' : '半径'}
          <input type="number" min={0.2} max={6} step={0.1} value={shape.radius}
            onChange={e => onChange(updateShape(motion, shape.id, { radius: num(+e.target.value, 0.2, 6) }))}/></label>}
        {shape.kind === 'ring' && <label>孔径
          <input type="number" min={0.1} max={5.9} step={0.1} value={shape.inner}
            onChange={e => onChange(updateShape(motion, shape.id, { inner: num(+e.target.value, 0.1, 5.9) }))}/></label>}
        {shape.kind === 'segment' && <label>长度
          <input type="number" min={0.2} max={14} step={0.1} value={shape.length}
            onChange={e => onChange(updateShape(motion, shape.id, { length: num(+e.target.value, 0.2, 14) }))}/></label>}
        {shape.kind === 'segment' && <label>粗细
          <input type="number" min={0.1} max={2} step={0.05} value={shape.width}
            onChange={e => onChange(updateShape(motion, shape.id, { width: num(+e.target.value, 0.1, 2) }))}/></label>}
      </div>
      <TrackEditor shape={shape} track="position" motion={motion} disabled={disabled} time={time} onChange={onChange}/>
      <TrackEditor shape={shape} track="scale" motion={motion} disabled={disabled} time={time} onChange={onChange}/>
      <TrackEditor shape={shape} track="rotation" motion={motion} disabled={disabled} time={time} onChange={onChange}/>
      <button className="wide" disabled={motion.shapes.length <= 0} onClick={() => onChange(removeShape(motion, shape.id))}>删除此形状</button>
    </fieldset>}
    <fieldset disabled={disabled}>
      <div className="sub-label">曲线路径</div>
      <div className="field-grid">
        <label>编辑<select value={editPath?.id ?? ''} onChange={e => setEditPathId(e.target.value)}>
          {motion.paths.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>名称<input value={editPath?.name ?? ''} maxLength={40} disabled={!editPath}
          onChange={e => editPath && onChange(updatePath(motion, editPath.id, { name: e.target.value }))}/></label>
      </div>
      {editPath && <>
        {editPath.points.map((pt, i) => <div className="point-row" key={i}>
          <input aria-label="x" type="number" min={-8} max={40} step={0.5} value={pt.x}
            onChange={e => onChange(updatePath(motion, editPath.id, {
              points: editPath.points.map((q, j) => (j === i ? { ...q, x: num(+e.target.value, -8, 40) } : q)),
            }))}/>
          <input aria-label="y" type="number" min={-8} max={20} step={0.5} value={pt.y}
            onChange={e => onChange(updatePath(motion, editPath.id, {
              points: editPath.points.map((q, j) => (j === i ? { ...q, y: num(+e.target.value, -8, 20) } : q)),
            }))}/>
          <button aria-label="删除控制点" disabled={editPath.points.length <= 2}
            onClick={() => onChange(updatePath(motion, editPath.id, { points: editPath.points.filter((_, j) => j !== i) }))}>×</button>
        </div>)}
        <label className="check-line"><input type="checkbox" checked={editPath.closed} disabled={editPath.points.length < 3}
          onChange={e => onChange(updatePath(motion, editPath.id, { closed: e.target.checked }))}/>闭合曲线</label>
      </>}
      <div className="add-row">
        <button className="mini-btn" disabled={!editPath || editPath.points.length >= 64}
          onClick={() => { if (!editPath) return; const last = editPath.points[editPath.points.length - 1];
            onChange(updatePath(motion, editPath.id, { points: [...editPath.points, { x: num(last.x + 3, -8, 40), y: last.y }] })); }}>＋控制点</button>
        <button className="mini-btn" disabled={motion.paths.length >= 24} onClick={() => { const r = addPath(motion); onChange(r.next); setEditPathId(r.id); }}>＋新路径</button>
        <button className="mini-btn" disabled={!editPath || !!usedBy.length} title={usedBy.length ? `被 ${usedBy.join('、')} 使用` : '删除此路径'}
          onClick={() => { if (!editPath) return; const next = removePath(motion, editPath.id); if (next) onChange(next); }}>删路径</button>
      </div>
    </fieldset>
    <p className="hint">位置关键帧 0→1 表示路径起点→终点。覆盖按连续扫描计算：两帧之间擦过圆片也会记录；相减洞口随形状运动实时追踪。</p>
  </section>;
}
