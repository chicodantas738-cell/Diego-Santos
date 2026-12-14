import React, { useEffect, useRef } from 'react';
import type { ColorThemeId } from '../types/audio';
import { studioAudio } from '../utils/audioEngine';
import {
  PeakHoldState,
  computeLogBands,
  resolveBarColor,
  smoothBandLevels,
  stepPeakHold,
} from '../utils/eqLogic';

interface TransportVuBarsProps {
  isPlaying: boolean;
  colorTheme: ColorThemeId;
  customColor: string;
}

export const TransportVuBars: React.FC<TransportVuBarsProps> = ({
  isPlaying,
  colorTheme,
  customColor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ isPlaying, colorTheme, customColor });
  propsRef.current = { isPlaying, colorTheme, customColor };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const count = 36;
    let smooth = new Array<number>(count).fill(0);
    let peakState: PeakHoldState = {
      peaks: new Array<number>(count).fill(0),
      holdTimers: new Array<number>(count).fill(0),
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.floor((rect.width || 480) * dpr));
      const h = Math.max(28, Math.floor((rect.height || 30) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now * 0.001;
      const { isPlaying: playing, colorTheme: theme, customColor: custom } = propsRef.current;

      const w = canvas.width;
      const h = canvas.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ctx.fillStyle = '#030509';
      ctx.fillRect(0, 0, w, h);

      const frame = studioAudio.getAnalysisFrame();
      const raw = computeLogBands(frame.freqData, count, frame.sampleRate, 2048);
      const targets = new Array<number>(count);
      for (let i = 0; i < count; i++) {
        const idle = 0.07 + 0.05 * Math.sin(tSec * 2.4 + i * 0.35);
        targets[i] = playing ? raw[i] : idle;
      }
      smooth = smoothBandLevels(targets, smooth, dt, 34, 10.5);
      const levels = smooth;
      peakState = stepPeakHold(levels, peakState, dt, 0.32, 0.9);

      const padX = 6 * dpr;
      const padY = 4 * dpr;
      const availW = w - padX * 2;
      const availH = h - padY * 2;
      const slotW = availW / count;
      const barW = Math.max(2 * dpr, slotW * 0.62);

      for (let i = 0; i < count; i++) {
        const x = padX + i * slotW + (slotW - barW) / 2;
        const val = levels[i];
        const barH = Math.max(2 * dpr, val * availH);
        const y = padY + availH - barH;
        const color = resolveBarColor(theme, i, count, val, tSec, custom);

        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, padY, barW, availH);

        ctx.fillStyle = color;
        ctx.fillRect(x, y, barW, barH);

        const py = padY + availH - peakState.peaks[i] * availH;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, py - 1.5 * dpr, barW, 1.5 * dpr);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      aria-label="Barras VU do player"
      className="overflow-hidden rounded-lg border border-white/10 bg-[#030509] p-1"
    >
      <canvas
        ref={canvasRef}
        data-testid="player-vu-bars-canvas"
        className="block h-7 w-full"
      />
    </div>
  );
};
