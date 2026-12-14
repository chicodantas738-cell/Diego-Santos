import React, { useEffect, useRef, useState } from 'react';
import butterchurnPkg from 'butterchurn';
import butterchurnExtraImagesPkg from 'butterchurn/lib/butterchurnExtraImages.min.js';
import type { ButterchurnVisualizer } from 'butterchurn';
import type { ColorThemeId } from '../types/audio';
import { studioAudio } from '../utils/audioEngine';
import {
  MilkDropOverlayType,
  PeakHoldState,
  computeLogBands,
  resolveBarColor,
  smoothBandLevels,
  stepPeakHold,
} from '../utils/eqLogic';

interface MilkDropStageProps {
  presetData: Record<string, unknown>;
  presetName: string;
  trackTitle: string;
  isPlaying: boolean;
  vuOverlay?: MilkDropOverlayType;
  colorTheme?: ColorThemeId;
  customColor?: string;
}

const NO_PRESET_MILKDROP_DATA: Record<string, unknown> = {
  baseVals: {
    rating: 3,
    gammaadj: 1.25,
    decay: 0.9,
    echo_zoom: 1.0,
    echo_alpha: 0.0,
    echo_orient: 0,
    wave_mode: 0,
    wave_thick: 0,
    wave_a: 0.12,
    wave_scale: 0.7,
    wave_smoothing: 0.85,
    wave_r: 0.12,
    wave_g: 0.25,
    wave_b: 0.45,
    modwavealphabyvolume: 0,
    zoomexp: 1.0,
    zoom: 1.006,
    rot: 0.0,
    warp: 0.0,
    cx: 0.5,
    cy: 0.5,
    dx: 0.0,
    dy: 0.0,
    sx: 1.0,
    sy: 1.0,
    ob_size: 0.0,
    ib_size: 0.0,
    mv_a: 0.0,
  },
  shapes: [],
  waves: [],
  init_eqs_str: '',
  frame_eqs_str: 'a.wave_a=0.04+0.08*a.bass;',
  pixel_eqs_str: '',
  warp: '',
  comp: '',
};

function detectSoftwareWebGL(canvas: HTMLCanvasElement): boolean {
  try {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software/i.test(renderer);
  } catch {
    return false;
  }
}

export const MilkDropStage: React.FC<MilkDropStageProps> = ({
  presetData,
  presetName,
  trackTitle,
  isPlaying,
  vuOverlay = 'none',
  colorTheme = 'rainbow',
  customColor = '#38bdf8',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualizerRef = useRef<ButterchurnVisualizer | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const lastTitleRef = useRef<string>('');
  const isSoftwareGlRef = useRef<boolean>(false);

  const overlayPropsRef = useRef({ vuOverlay, colorTheme, customColor, isPlaying });
  overlayPropsRef.current = { vuOverlay, colorTheme, customColor, isPlaying };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let rafId = 0;
    let timerId = 0;
    let ro: ResizeObserver | null = null;

    try {
      const { context, outputNode } = studioAudio.ensureGraph();
      const rect = canvas.getBoundingClientRect();
      const isSw = detectSoftwareWebGL(canvas);
      isSoftwareGlRef.current = isSw;
      const pixelRatio = isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor((rect.width || 640) * pixelRatio));
      const h = Math.max(200, Math.floor((rect.height || 360) * pixelRatio));
      canvas.width = w;
      canvas.height = h;

      const bc =
        (butterchurnPkg as unknown as { default?: typeof butterchurnPkg }).default ?? butterchurnPkg;
      const visualizer = bc.createVisualizer(context, canvas, {
        width: w,
        height: h,
        pixelRatio,
        textureRatio: 1,
      });

      const extraMod =
        (butterchurnExtraImagesPkg as unknown as { default?: typeof butterchurnExtraImagesPkg })
          .default ?? butterchurnExtraImagesPkg;
      if (extraMod && typeof extraMod.getImages === 'function') {
        visualizer.loadExtraImages(extraMod.getImages());
      }

      visualizer.connectAudio(outputNode);
      const initialData =
        overlayPropsRef.current.vuOverlay === 'bars-no-preset'
          ? NO_PRESET_MILKDROP_DATA
          : presetData;
      try {
        visualizer.loadPreset(initialData, 0);
      } catch {
        // Fallback to clean no-preset scene if initial preset fails to compile
        visualizer.loadPreset(NO_PRESET_MILKDROP_DATA, 0);
      }
      visualizerRef.current = visualizer;

      const handleResize = () => {
        if (!canvas || !visualizerRef.current) return;
        const r = canvas.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const rw = Math.floor(r.width * pixelRatio);
        const rh = Math.floor(r.height * pixelRatio);
        canvas.width = rw;
        canvas.height = rh;
        visualizerRef.current.setRendererSize(rw, rh);
      };

      ro = new ResizeObserver(handleResize);
      ro.observe(canvas);

      const frameInterval = isSw ? 65 : 0;
      const tick = () => {
        if (cancelled) return;
        try {
          visualizerRef.current?.render();
        } catch {
          // ignore transient webgl frame error
        }
        if (frameInterval > 0) {
          timerId = window.setTimeout(() => {
            if (!cancelled) rafId = requestAnimationFrame(tick);
          }, frameInterval);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
      setWebglError(null);
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'WebGL2 indisponível neste dispositivo.'
      );
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro?.disconnect();
      visualizerRef.current = null;
    };
  }, []);

  // Load preset or clean neutral preset-free scene when selection or overlay mode changes
  useEffect(() => {
    if (!visualizerRef.current) return;
    try {
      if (vuOverlay === 'bars-no-preset') {
        visualizerRef.current.loadPreset(NO_PRESET_MILKDROP_DATA, 0.5);
      } else if (presetData) {
        visualizerRef.current.loadPreset(presetData, 1.4);
      }
    } catch {
      // ignore invalid shader preset fallback
    }
  }, [presetData, vuOverlay]);

  // Launch Winamp-style song title animation on track change (only when preset mode is active)
  useEffect(() => {
    if (!visualizerRef.current || !isPlaying || !trackTitle || vuOverlay === 'bars-no-preset') return;
    if (lastTitleRef.current !== trackTitle) {
      lastTitleRef.current = trackTitle;
      try {
        visualizerRef.current.launchSongTitleAnim(trackTitle);
      } catch {
        // optional
      }
    }
  }, [trackTitle, isPlaying, vuOverlay]);

  // Transparent reactive VU overlay canvas layered over MilkDrop2
  useEffect(() => {
    if (vuOverlay === 'none') return;
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let smoothBands = new Array<number>(32).fill(0);
    let peakState: PeakHoldState = {
      peaks: new Array<number>(32).fill(0),
      holdTimers: new Array<number>(32).fill(0),
    };
    let smoothL = 0;
    let smoothR = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor((rect.width || 640) * dpr));
      const h = Math.max(200, Math.floor((rect.height || 360) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const renderOverlay = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now * 0.001;
      const {
        vuOverlay: curOverlay,
        colorTheme: theme,
        customColor: custom,
        isPlaying: playing,
      } = overlayPropsRef.current;

      const w = canvas.width;
      const h = canvas.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ctx.clearRect(0, 0, w, h);

      if (curOverlay !== 'none') {
        const frame = studioAudio.getAnalysisFrame();

        // Measured lower contrast scrim so VU LEDs / bars stay crisp over shaders
        const scrimStart = curOverlay === 'bars-no-preset' ? h * 0.15 : h * 0.34;
        const scrim = ctx.createLinearGradient(0, scrimStart, 0, h);
        scrim.addColorStop(0, 'rgba(2, 4, 10, 0)');
        scrim.addColorStop(0.45, 'rgba(2, 4, 10, 0.32)');
        scrim.addColorStop(1, 'rgba(2, 4, 10, 0.78)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, scrimStart, w, h - scrimStart);

        if (curOverlay === 'leds-thin') {
          const count = 26;
          const raw = computeLogBands(frame.freqData, count, frame.sampleRate, 2048);
          const targets = new Array<number>(count);
          for (let i = 0; i < count; i++) {
            const idle = 0.06 + 0.04 * Math.sin(tSec * 2.2 + i * 0.42);
            targets[i] = playing ? raw[i] : idle;
          }
          const bands = smoothBandLevels(targets, smoothBands, dt, 34, 10.5);
          for (let i = 0; i < count; i++) smoothBands[i] = bands[i];
          peakState = stepPeakHold(bands, peakState, dt, 0.36, 0.85);

          const padX = 20 * dpr;
          const padBottom = 20 * dpr;
          const availW = w - padX * 2;
          const availH = h * 0.56;
          const baseY = h - padBottom;
          const slotW = availW / count;
          const ledW = Math.max(2.5 * dpr, Math.min(7.5 * dpr, slotW * 0.42));
          const rows = 22;
          const gapY = 2.5 * dpr;
          const ledH = Math.max(1.5, (availH - gapY * (rows - 1)) / rows);

          for (let i = 0; i < count; i++) {
            const x = padX + i * slotW + (slotW - ledW) / 2;
            const exactLit = bands[i] * rows;
            const fullLit = Math.floor(exactLit);
            const frac = exactLit - fullLit;
            const peakRow = Math.min(rows - 1, Math.floor(peakState.peaks[i] * rows));

            for (let r = 0; r < rows; r++) {
              const y = baseY - (r + 1) * ledH - r * gapY;
              const ratio = (r + 1) / rows;
              if (r < fullLit || r === peakRow) {
                const col = resolveBarColor(theme, i, count, ratio, tSec, custom);
                ctx.fillStyle = r === peakRow && r >= fullLit ? '#ffffff' : col;
                ctx.globalAlpha = r === peakRow && r >= fullLit ? 0.98 : 0.94;
              } else if (r === fullLit && frac > 0.08) {
                ctx.fillStyle = resolveBarColor(theme, i, count, ratio, tSec, custom);
                ctx.globalAlpha = 0.16 + frac * 0.78;
              } else {
                ctx.fillStyle = 'rgba(255,255,255,0.10)';
                ctx.globalAlpha = 1;
              }
              ctx.beginPath();
              ctx.roundRect(x, y, ledW, ledH, 2 * dpr);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        } else if (curOverlay === 'dynamic' || curOverlay === 'bars-no-preset') {
          const isNoPreset = curOverlay === 'bars-no-preset';
          const count = isNoPreset ? 22 : 18;
          const raw = computeLogBands(frame.freqData, count, frame.sampleRate, 2048);
          const targets = new Array<number>(count);
          for (let i = 0; i < count; i++) {
            const idle = 0.06 + 0.045 * Math.sin(tSec * 2.4 + i * 0.5);
            targets[i] = playing ? raw[i] : idle;
          }
          const bands = smoothBandLevels(targets, smoothBands, dt, 34, 10.5);
          for (let i = 0; i < count; i++) smoothBands[i] = bands[i];
          peakState = stepPeakHold(bands, peakState, dt, 0.42, 0.8);

          const targetL = playing ? frame.rmsLeft : 0.08 + 0.03 * Math.sin(tSec * 2.1);
          const targetR = playing ? frame.rmsRight : 0.08 + 0.03 * Math.cos(tSec * 2.1);
          smoothL += (targetL - smoothL) * (targetL > smoothL ? 0.5 : 0.18);
          smoothR += (targetR - smoothR) * (targetR > smoothR ? 0.5 : 0.18);

          const padX = 24 * dpr;
          const padBottom = 30 * dpr;
          const availW = w - padX * 2;
          const availH = isNoPreset ? h * 0.7 : h * 0.56;
          const baseY = h - padBottom;
          const topY = baseY - availH;
          const slotW = availW / count;
          const barW = Math.max(
            3 * dpr,
            Math.min((isNoPreset ? 14 : 10) * dpr, slotW * (isNoPreset ? 0.54 : 0.36))
          );

          for (let i = 0; i < count; i++) {
            const cx = padX + i * slotW + slotW / 2;
            const x = cx - barW / 2;
            const val = bands[i];
            const barH = Math.max(3 * dpr, val * availH);
            const y = baseY - barH;
            const color = resolveBarColor(theme, i, count, val, tSec, custom);

            // Translucent track rail
            ctx.fillStyle = 'rgba(2, 4, 10, 0.42)';
            ctx.fillRect(x, topY, barW, availH);
            ctx.strokeStyle = 'rgba(255,255,255,0.10)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, topY, barW, availH);

            ctx.fillStyle = color;
            ctx.globalAlpha = 0.94;
            ctx.fillRect(x, y, barW, barH);

            // Subtle baseline reflection
            ctx.globalAlpha = 0.28;
            ctx.fillRect(x, baseY + 3 * dpr, barW, Math.min(14 * dpr, barH * 0.22));
            ctx.globalAlpha = 1;

            // Floating white peak cap
            const py = baseY - peakState.peaks[i] * availH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x - 1 * dpr, py - 2.5 * dpr, barW + 2 * dpr, 2.5 * dpr);
          }

          // Dynamic stereo balance energy ribbon along bottom edge
          const midX = w / 2;
          const halfSpan = availW * 0.46;
          const barY = h - 10 * dpr;
          const barHeight = 3 * dpr;

          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(midX - halfSpan, barY, halfSpan * 2, barHeight);

          const leftLen = Math.min(1, smoothL) * halfSpan;
          const rightLen = Math.min(1, smoothR) * halfSpan;
          ctx.fillStyle = resolveBarColor(theme, 2, count, smoothL, tSec, custom);
          ctx.fillRect(midX - leftLen, barY, leftLen, barHeight);
          ctx.fillStyle = resolveBarColor(theme, count - 3, count, smoothR, tSec, custom);
          ctx.fillRect(midX, barY, rightLen, barHeight);
        } else if (curOverlay === 'visualizer-vu') {
          const count = 24;
          const raw = computeLogBands(frame.freqData, count, frame.sampleRate, 2048);
          const targets = new Array<number>(count);
          for (let i = 0; i < count; i++) {
            const idle = 0.07 + 0.045 * Math.sin(tSec * 2.3 + i * 0.45);
            targets[i] = playing ? raw[i] : idle;
          }
          const bands = smoothBandLevels(targets, smoothBands, dt, 34, 10.5);
          for (let i = 0; i < count; i++) smoothBands[i] = bands[i];
          peakState = stepPeakHold(bands, peakState, dt, 0.4, 0.78);

          const targetL = playing ? frame.rmsLeft : 0.08 + 0.03 * Math.sin(tSec * 2.1);
          const targetR = playing ? frame.rmsRight : 0.08 + 0.03 * Math.cos(tSec * 2.1);
          smoothL += (targetL - smoothL) * (targetL > smoothL ? 0.52 : 0.18);
          smoothR += (targetR - smoothR) * (targetR > smoothR ? 0.52 : 0.18);

          // Upper oscilloscope wave over MilkDrop2 preset
          const td = frame.timeData;
          const waveCenterY = h * 0.3;
          ctx.beginPath();
          const step = Math.max(1, Math.floor(td.length / 180));
          for (let i = 0; i < td.length; i += step) {
            const x = 22 * dpr + (i / (td.length - 1)) * (w - 44 * dpr);
            const amp = playing ? (td[i] - 128) / 128 : Math.sin(tSec * 3.5 + i * 0.05) * 0.12;
            const y = waveCenterY + amp * (h * 0.14);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = resolveBarColor(theme, 4, 12, 0.9, tSec, custom);
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();

          // Spectrum VU bars + peak ribbon in lower half
          const padX = 24 * dpr;
          const padBottom = 32 * dpr;
          const availW = w - padX * 2;
          const availH = h * 0.48;
          const baseY = h - padBottom;
          const slotW = availW / count;
          const barW = Math.max(3 * dpr, slotW * 0.6);

          for (let i = 0; i < count; i++) {
            const x = padX + i * slotW + (slotW - barW) / 2;
            const val = bands[i];
            const barH = Math.max(2.5 * dpr, val * availH);
            const y = baseY - barH;
            const col = resolveBarColor(theme, i, count, val, tSec, custom);
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.88;
            ctx.fillRect(x, y, barW, barH);
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x, y, barW, 2 * dpr);
          }

          ctx.beginPath();
          for (let i = 0; i < count; i++) {
            const px = padX + i * slotW + slotW / 2;
            const py = baseY - peakState.peaks[i] * availH;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 1.5 * dpr;
          ctx.stroke();

          // Stereo L/R bottom indicator bars with clean labels
          const meterW = Math.min(180 * dpr, availW * 0.42);
          const meterY = h - 13 * dpr;
          const meterH = 4 * dpr;
          ctx.font = `700 ${Math.round(8.5 * dpr)}px "JetBrains Mono", monospace`;
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'left';
          ctx.fillText('L', padX, meterY + 3 * dpr);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(padX + 12 * dpr, meterY, meterW, meterH);
          ctx.fillStyle = resolveBarColor(theme, 1, 10, smoothL, tSec, custom);
          ctx.fillRect(padX + 12 * dpr, meterY, Math.min(1, smoothL) * meterW, meterH);

          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'right';
          ctx.fillText('R', w - padX, meterY + 3 * dpr);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(w - padX - 12 * dpr - meterW, meterY, meterW, meterH);
          ctx.fillStyle = resolveBarColor(theme, 8, 10, smoothR, tSec, custom);
          const rw = Math.min(1, smoothR) * meterW;
          ctx.fillRect(w - padX - 12 * dpr - rw, meterY, rw, meterH);
        }
      }

      const interval = isSoftwareGlRef.current ? 65 : 0;
      if (interval > 0) {
        timerId = window.setTimeout(() => {
          if (!cancelled) rafId = requestAnimationFrame(renderOverlay);
        }, interval);
      } else {
        rafId = requestAnimationFrame(renderOverlay);
      }
    };

    rafId = requestAnimationFrame(renderOverlay);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
    };
  }, [vuOverlay]);

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xl bg-[#04060b] p-6 text-center">
        <p className="text-sm font-medium text-rose-400">
          Motor MilkDrop2 (WebGL2) indisponível
        </p>
        <p className="mt-1 text-xs text-slate-400">{webglError}</p>
      </div>
    );
  }

  const stageLabel =
    vuOverlay === 'leds-thin'
      ? `MilkDrop VU LEDs Finos · ${presetName}`
      : vuOverlay === 'dynamic'
      ? `MilkDrop VU Dinâmico · ${presetName}`
      : vuOverlay === 'bars-no-preset'
      ? 'MilkDrop Barras VU · Sem Preset'
      : vuOverlay === 'visualizer-vu'
      ? `MilkDrop Visualizer VU · ${presetName}`
      : `MilkDrop2 · ${presetName}`;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#020408]">
      <canvas
        ref={canvasRef}
        data-testid="milkdrop-webgl-canvas"
        data-preset-name={vuOverlay === 'bars-no-preset' ? 'sem-preset' : presetName}
        data-vu-overlay={vuOverlay}
        className="block h-full w-full"
      />
      {vuOverlay !== 'none' && (
        <canvas
          ref={overlayCanvasRef}
          data-testid="milkdrop-vu-overlay-canvas"
          data-vu-overlay={vuOverlay}
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
      )}
      <div
        className={`pointer-events-none absolute left-3 z-10 flex items-center text-[11px] text-white/80 ${
          vuOverlay === 'none' ? 'bottom-2.5 right-3' : 'top-3 right-32'
        }`}
      >
        <span className="truncate bg-black/60 px-2 py-0.5 rounded">{stageLabel}</span>
      </div>
    </div>
  );
};
