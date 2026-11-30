import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, PatternPanel, createScene, paintCell } from '../features/patterns';
import { RulesPanel } from '../features/rules';
import { Timeline, compileShow, formatTime, samplePlan, useTransport } from '../features/choreography';
import { MechanicalAudio, SoundPanel } from '../features/sound';
import { RecordingPanel, downloadBlob, safeName, useRecorder } from '../features/recording';
import { ConstraintPanel, MotionBoard, MotionPanel, MotionTimeline, shapePositionAt, useMotionPlan } from '../features/motion';
import { createMotion } from '../shared/defaults';
import { validateDocument } from '../shared/validate';
import type { Mode, MotionShow, Scene } from '../shared/types';
import { useDocument } from './useDocument';

export function App() {
  const { document:show,setDocument:setShow,notice,setNotice }=useDocument();
  const mode:Mode=show.mode??'scenes';
  const motionDoc=useMemo(()=>show.motion??createMotion(),[show.motion]);
  const [selected,setSelected]=useState(show.scenes[0].id);
  const [selectedShape,setSelectedShape]=useState(motionDoc.shapes[0]?.id??'');
  const [showIdeal,setShowIdeal]=useState(true);
  const [showErrors,setShowErrors]=useState(true);
  const scene=show.scenes.find(item=>item.id===selected)??show.scenes[0];
  const scenesPlan=useMemo(()=>compileShow(show),[show]);
  const motionResult=useMotionPlan(motionDoc,show.rules,mode==='motion');
  const plan=mode==='motion'&&motionResult?motionResult.plan:scenesPlan;
  const transport=useTransport(plan.duration), recorder=useRecorder();
  const audio=useRef<MechanicalAudio|null>(null), input=useRef<HTMLInputElement>(null);
  const locked=transport.playing||recorder.recording;
  const previewing=transport.playing||transport.time>0;
  const discs=useMemo(()=>{
    if(mode==='motion')return samplePlan(plan,transport.time);
    return previewing?samplePlan(plan,transport.time):scene.cells.map(face=>({face,angle:0,moving:false}));
  },[mode,plan,transport.time,scene,previewing]);
  useEffect(()=>{ audio.current=new MechanicalAudio(); return()=>audio.current?.dispose(); },[]);
  useEffect(()=>{ if(!transport.playing)audio.current?.stop(); },[transport.playing]);
  function editScene(next:Scene) {
    transport.stop(); setShow(current=>({...current,scenes:current.scenes.map(item=>item.id===next.id?next:item)}));
  }
  function editMotion(next:MotionShow) { transport.stop(); setShow(current=>({...current,motion:next})); }
  function switchMode(next:Mode) { transport.stop(); setShow(current=>({...current,mode:next})); }
  async function play() {
    try {
      const ready=await audio.current?.play(plan,show.sound,transport.time>=plan.duration?0:transport.time);
      if(ready)transport.play();
    } catch { setNotice('浏览器未能开启声音。请再次点击播放。'); }
  }
  function changeScenes(scenes:Scene[]) { transport.stop();setShow(current=>({...current,scenes})); }
  async function importFile(file:File) {
    try {
      if(file.size>2000000)throw new Error('演出文件超过 2 MB，请检查文件。');
      const next=validateDocument(JSON.parse(await file.text()));
      transport.stop();setShow(next);setSelected(next.scenes[0].id);setSelectedShape(next.motion?.shapes[0]?.id??'');setNotice('演出文件已载入。');
    } catch(error) { setNotice(error instanceof Error?error.message:'文件无法读取。'); }
  }
  const pinAnchor=()=>{
    const id=motionDoc.shapes.some(s=>s.id===selectedShape)?selectedShape:motionDoc.shapes[0]?.id;
    return id?shapePositionAt(motionDoc,id,transport.time):null;
  };
  const sceneLabel=show.scenes.find(s=>scenesPlan.cues.some(c=>c.sceneId===s.id&&transport.time>=c.start&&transport.time<c.end))?.name??'演出结束';
  return <div className="studio"><header className="topbar"><div className="brand"><b>FOLD<span>●</span></b><div>机械翻点屏<br/><small>CHOREOGRAPHY STUDIO</small></div></div>
    <div className="project-name"><input aria-label="演出名称" maxLength={80} disabled={locked} value={show.title} onChange={e=>setShow({...show,title:e.target.value})}/><span className="save-state"><i/>本地自动保存</span></div>
    <div className="project-actions"><button disabled={locked} onClick={()=>input.current?.click()}>打开演出</button><button onClick={()=>downloadBlob(new Blob([JSON.stringify(show,null,2)],{type:'application/json'}),`${safeName(show.title)}.json`)}>↓ 保存文件</button><input ref={input} hidden type="file" accept=".json,application/json" onChange={e=>{ const file=e.target.files?.[0]; if(file)void importFile(file);e.target.value=''; }}/></div>
  </header>
  {notice && <div className="notice" role="status">{notice}<button aria-label="关闭提示" onClick={()=>setNotice('')}>×</button></div>}
  <main><div className="work-heading"><div><span className="eyebrow">THE MECHANICAL STAGE</span><h1>让图案，响起来。</h1></div><div className="device-tag mono"><span className="dot yellow"/>32 × 12 / FLIP-DOT</div></div>
    <div className="mode-tabs" role="tablist" aria-label="工作区模式">
      <button role="tab" aria-selected={mode==='scenes'} className={mode==='scenes'?'active':''} disabled={locked} onClick={()=>switchMode('scenes')}>点阵场景</button>
      <button role="tab" aria-selected={mode==='motion'} className={mode==='motion'?'active':''} disabled={locked} onClick={()=>switchMode('motion')}>几何动作</button>
    </div>
    <div className="workspace">
      {mode==='scenes'
        ?<PatternPanel scene={scene} disabled={locked} onChange={editScene}/>
        :<MotionPanel motion={motionDoc} selectedId={selectedShape} disabled={locked} time={transport.time} onSelect={setSelectedShape} onChange={editMotion}/>}
      <section className="stage"><div className="stage-toolbar"><span className="stage-label"><i className={transport.playing?'dot yellow':'dot muted'}/>{mode==='motion'
        ?(transport.playing?'演出中 · 几何动作':'几何动作 · 理想与实际对照')
        :`${transport.playing?'演出中':previewing?'预览已暂停':'图案编辑'} · ${previewing?sceneLabel:scene.name}`}</span><span className="mono">{discs.filter(d=>d.moving).length} / {show.rules.capacity} 在途</span></div>
      {mode==='motion'&&motionResult
        ?<MotionBoard discs={discs} motion={motionDoc} time={transport.time} ideal={motionResult.ideal} pinStatus={motionResult.pinStatus} showIdeal={showIdeal} showErrors={showErrors}/>
        :<Board discs={discs} editing={!locked&&!previewing} onPaint={(cell,value)=>editScene(paintCell(scene,cell,value))}/>}
      <div className="stage-footer">{mode==='motion'
        ?<><span>黄铜亮面 = 实际圆片 · 线框 = 理想轮廓 · 红圈 = 漏显 · 橙圈 = 多显</span><span className="overlay-toggles"><label><input type="checkbox" checked={showIdeal} onChange={e=>setShowIdeal(e.target.checked)}/>理想轮廓</label><label><input type="checkbox" checked={showErrors} onChange={e=>setShowErrors(e.target.checked)}/>误差标记</label></span></>
        :<><span>黄铜亮面 / 石墨暗面</span><span>{previewing?'停止后返回图案编辑':'点击圆片绘制 · 拖动连续涂画'}</span></>}</div>
      <div className="transport"><div className="transport-buttons"><button className="stop-button" aria-label="停止并返回编辑" disabled={recorder.recording} onClick={transport.stop}>■</button><button className="play-button" disabled={recorder.recording} onClick={transport.playing?transport.pause:play}>{transport.playing?'Ⅱ 暂停演出':'▶ 播放演出'}</button></div><div className="time-display mono">{formatTime(transport.time)}<small> / {formatTime(plan.duration)}</small></div><div className="plan-stat"><b>{plan.events.length}</b> 次翻转<span>峰值并发 {plan.peak}</span></div></div>
      </section>
      {mode==='scenes'
        ?<RulesPanel rules={show.rules} disabled={locked} onChange={rules=>{transport.stop();setShow({...show,rules});}}/>
        :<div className="side-stack">{motionResult&&<ConstraintPanel motion={motionDoc} result={motionResult} disabled={locked} time={transport.time} anchor={pinAnchor} onChange={editMotion} onSeek={transport.seek}/>}<RulesPanel rules={show.rules} disabled={locked} onChange={rules=>{transport.stop();setShow({...show,rules});}}/></div>}
      <div className="bottom-main">
        {mode==='scenes'&&<Timeline scenes={show.scenes} selected={scene.id} plan={scenesPlan} time={transport.time} disabled={locked} onSelect={id=>{transport.stop();setSelected(id);}} onSeek={time=>{if(!recorder.recording)transport.seek(time);}} onHold={(id,value)=>changeScenes(show.scenes.map(s=>s.id===id?{...s,hold:value}:s))} onAdd={()=>{const next=createScene();changeScenes([...show.scenes,next]);setSelected(next.id);}} onRemove={id=>{const next=show.scenes.filter(s=>s.id!==id);changeScenes(next);if(id===scene.id)setSelected(next[0].id);}} onMove={(id,delta)=>{const next=[...show.scenes],i=next.findIndex(s=>s.id===id);[next[i],next[i+delta]]=[next[i+delta],next[i]];changeScenes(next);}}/>}
        {mode==='motion'&&motionResult&&<MotionTimeline motion={motionDoc} result={motionResult} time={transport.time} onSeek={time=>{if(!recorder.recording)transport.seek(time);}}/>}
      <RecordingPanel duration={plan.duration} events={plan.events.length} recording={recorder.recording} progress={recorder.progress} message={recorder.message} onCancel={recorder.cancel} onRecord={()=>{transport.stop();void recorder.start(structuredClone(show),plan);}}/></div>
      <SoundPanel settings={show.sound} disabled={locked} onChange={sound=>{transport.stop();setShow({...show,sound});}} onTest={play}/>
    </div>
  </main><footer className="app-footer"><span>FOLD · 把每一次翻转编进节奏</span><span className="mono">LOCAL WORKSPACE / xh-001</span></footer></div>;
}
