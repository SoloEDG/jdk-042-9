import { useEffect, useRef } from 'react';
import { CELL_COUNT, type DiscState, type MotionShow } from '../../../shared/types';
import { BOARD_HEIGHT, BOARD_WIDTH, drawBoard } from '../../patterns/lib/render';
import { coveredAt, type Interval } from '../lib/coverage';
import { drawMotionOverlay } from '../lib/render';

interface Props {
  discs: DiscState[];
  motion: MotionShow;
  time: number;
  ideal: Interval[][];
  pinStatus: boolean[];
  showIdeal: boolean;
  showErrors: boolean;
}

export function MotionBoard({ discs, motion, time, ideal, pinStatus, showIdeal, showErrors }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    drawBoard(ctx, discs, BOARD_WIDTH, BOARD_HEIGHT);
    let mismatches: Map<number, 'missed' | 'extra'> | null = null;
    if (showErrors) {
      mismatches = new Map();
      for (let cell = 0; cell < CELL_COUNT; cell++) {
        const want = coveredAt(ideal[cell], time) ? 1 : 0;
        if (want !== discs[cell].face) mismatches.set(cell, want ? 'missed' : 'extra');
      }
    }
    drawMotionOverlay(ctx, motion, time, { showIdeal, mismatches, pinStatus });
  }, [discs, motion, time, ideal, showIdeal, showErrors, pinStatus]);
  return <canvas ref={canvas} width={BOARD_WIDTH} height={BOARD_HEIGHT} className="board"
    aria-label="几何动作预览：实际圆片与理想轮廓对照"/>;
}
