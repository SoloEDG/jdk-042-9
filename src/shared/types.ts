export const COLS = 32;
export const ROWS = 12;
export const CELL_COUNT = COLS * ROWS;
export type Order = 'rows' | 'columns' | 'radial' | 'scatter';
export type Mode = 'scenes' | 'motion';
export interface Scene { id: string; name: string; cells: number[]; hold: number }
export interface FlipRules { order: Order; capacity: number; duration: number; stagger: number }
export interface SoundSettings { enabled: boolean; volume: number; tone: number; spread: number }
export type BoolOp = 'union' | 'intersect' | 'subtract';
export type ShapeKind = 'circle' | 'ring' | 'segment';
export interface TrackKey { t: number; v: number }
export interface MotionPath { id: string; name: string; closed: boolean; points: { x: number; y: number }[] }
export interface MotionTracks { position: TrackKey[]; scale: TrackKey[]; rotation: TrackKey[] }
export interface MotionShape {
  id: string; name: string; kind: ShapeKind; op: BoolOp; pathId: string;
  radius: number; inner: number; length: number; width: number;
  tracks: MotionTracks;
}
export interface MotionPin { id: string; time: number; x: number; y: number }
export interface MotionShow { duration: number; deviation: number; paths: MotionPath[]; shapes: MotionShape[]; pins: MotionPin[] }
export interface ShowDocument {
  version: 1;
  title: string;
  mode?: Mode;
  scenes: Scene[];
  rules: FlipRules;
  sound: SoundSettings;
  motion?: MotionShow;
}
export interface FlipEvent { cell: number; from: number; to: number; start: number; end: number; sceneId: string }
export interface CueSpan { sceneId: string; start: number; settled: number; end: number; flips: number }
export interface PerformancePlan { events: FlipEvent[]; cues: CueSpan[]; duration: number; peak: number }
export interface DiscState { face: number; angle: number; moving: boolean }
