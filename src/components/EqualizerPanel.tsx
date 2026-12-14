import React, { useEffect, useRef } from 'react';
import { Power, RotateCcw } from 'lucide-react';
import type { ColorThemeId } from '../types/audio';
import { studioAudio } from '../utils/audioEngine';
import {
  EQ_FREQUENCIES,
  EQ_LABELS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  EQ_PRESETS,
  PeakHoldState,
  computeLogBands,
  formatFrequencyLabel,
  resolveBarColor,
  smoothBandLevels,
  stepPeakHold,
} from '../utils/eqLogic';

interface EqualizerPanelProps {
  gains: number[];
  eqEnabled: boolean;
  preampDb: number;
  activePresetId: string;
  isPlaying: boolean;
  colorTheme: ColorThemeId;
  customColor: string;
  onChangeBand: (index: number, db: number) => void;
  onChangePreamp: (db: number) => void;
  onToggleEnabled: () => void;
  onSelectPreset: (presetId: string) => void;
  onResetFlat: () => void;
  accentButtonClass: string;
  accentHex: string;
}

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({
  gains,
  eqEnabled,
  preampDb,
  activePresetId,
  isPlaying,
  colorTheme,
  customColor,
  onChangeBand,
  onChangePreamp,
  onToggleEnabled,
  onSelectPreset,
  onResetFlat,
  accentButtonClass,
  accentHex,
}) => {
  const vuCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vuPropsRef = useRef({ isPlaying, colorTheme, customColor });
  vuPropsRef.current = { isPlaying, colorTheme, customColor };

  useEffect(() => {
    const canvas = vuCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let smooth10 = new Array<number>(10).fill(0);
    let peakState: PeakHoldState = {
      peaks: new Array<number>(10).fill(0),
      holdTimers: new Array<number>(10).fill(0),
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor((rect.width || 360) * dpr));
      const h = Math.max(100, Math.floor((rect.height || 140) * dpr));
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
      const { isPlaying: playing, colorTheme: theme, customColor: custom } = vuPropsRef.current;

      const w = canvas.width;
      const h = canvas.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ctx.clearRect(0, 0, w, h);

      const frame = studioAudio.getAnalysisFrame();
      const raw = computeLogBands(frame.freqData, 10, frame.sampleRate, 2048);
      const targets = new Array<number>(10);
      for (let i = 0; i < 10; i++) {
        const idle = 0.06 + 0.04 * Math.sin(tSec * 2.1 + i * 0.55);
        targets[i] = playing ? raw[i] : idle;
      }
      smooth10 = smoothBandLevels(targets, smooth10, dt, 34, 10.5);
      const bands = smooth10;
      peakState = stepPeakHold(bands, peakState, dt, 0.35, 0.85);

      const colCount = 10;
      const padX = 6 * dpr;
      const padT = 22 * dpr;
      const padB = 22 * dpr;
      const availW = w - padX * 2;
      const availH = Math.max(20, h - padT - padB);
      const slotW = availW / colCount;
      const barW = Math.max(8 * dpr, slotW * 0.52);
      const segs = 14;
      const gapY = 2 * dpr;
      const segH = Math.max(1.5, (availH - gapY * (segs - 1)) / segs);

      for (let i = 0; i < colCount; i++) {
        const x = padX + i * slotW + (slotW - barW) / 2;
        const exactLit = bands[i] * segs;
        const fullLit = Math.floor(exactLit);
        const frac = exactLit - fullLit;
        const peakRow = Math.min(segs - 1, Math.floor(peakState.peaks[i] * segs));

        for (let s = 0; s < segs; s++) {
          const y = padT + availH - (s + 1) * segH - s * gapY;
          const ratio = (s + 1) / segs;
          if (s < fullLit || s === peakRow) {
            ctx.fillStyle = resolveBarColor(theme, i, colCount, ratio, tSec, custom);
            ctx.globalAlpha = s === peakRow && s >= fullLit ? 0.62 : 0.36;
          } else if (s === fullLit && frac > 0.08) {
            ctx.fillStyle = resolveBarColor(theme, i, colCount, ratio, tSec, custom);
            ctx.globalAlpha = 0.1 + frac * 0.28;
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.03)';
            ctx.globalAlpha = 1;
          }
          ctx.fillRect(x, y, barW, segH);
        }
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Build SVG response curve preview
  const svgW = 360;
  const svgH = 56;
  const pts = gains.map((g, idx) => {
    const x = 14 + (idx / (gains.length - 1)) * (svgW - 28);
    const norm = (g - EQ_MIN_DB) / (EQ_MAX_DB - EQ_MIN_DB);
    const y = svgH - 8 - norm * (svgH - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <div className="flex flex-col gap-3">
      {/* EQ Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleEnabled}
          aria-pressed={eqEnabled}
          data-vu-band="1"
          data-vu-active={eqEnabled ? 'true' : 'false'}
          className={`vu-btn-border min-h-[40px] flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
            eqEnabled
              ? accentButtonClass
              : 'bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {eqEnabled ? 'EQ Ligado (Real)' : 'EQ Bypass'}
        </button>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Preset de Equalizador"
            value={activePresetId}
            onChange={(e) => onSelectPreset(e.target.value)}
            className="min-h-[40px] rounded-lg border border-white/10 bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {EQ_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="custom">Personalizado</option>
          </select>

          <button
            type="button"
            onClick={onResetFlat}
            aria-label="Zerar equalizador"
            data-vu-band="5"
            className="vu-btn-border min-h-[40px] flex items-center gap-1 rounded-lg border bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Flat
          </button>
        </div>
      </div>

      {/* Live Response Curve Preview */}
      <div className="rounded-lg border border-white/10 bg-[#030509] p-2">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-14 w-full overflow-visible"
          aria-hidden="true"
        >
          <line
            x1="10"
            y1={svgH / 2}
            x2={svgW - 10}
            y2={svgH / 2}
            stroke="rgba(255,255,255,0.12)"
            strokeDasharray="3 3"
          />
          <polyline
            fill="none"
            stroke={eqEnabled ? accentHex : '#64748b'}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pts.join(' ')}
          />
        </svg>
      </div>

      {/* Preamp Slider */}
      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
        <label
          htmlFor="eq-preamp-slider"
          className="text-xs font-medium text-slate-300 whitespace-nowrap"
        >
          Pré-Amp
        </label>
        <input
          id="eq-preamp-slider"
          type="range"
          min={EQ_MIN_DB}
          max={EQ_MAX_DB}
          step={0.5}
          value={preampDb}
          onChange={(e) => onChangePreamp(Number(e.target.value))}
          className="studio-slider flex-1"
        />
        <span className="w-14 text-right font-mono-tabular text-xs text-slate-200">
          {preampDb > 0 ? `+${preampDb.toFixed(1)}` : preampDb.toFixed(1)} dB
        </span>
      </div>

      {/* 10 Real Frequency Faders + Live 10-Band VU Bars behind each fader */}
      <div
        data-testid="eq-10-bands"
        className="relative grid grid-cols-10 gap-1 overflow-hidden rounded-xl border border-white/10 bg-[#030509] px-1.5 py-3"
      >
        <canvas
          ref={vuCanvasRef}
          data-testid="eq-vu-bars-canvas"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
        {EQ_FREQUENCIES.map((freq, idx) => {
          const val = gains[idx] ?? 0;
          return (
            <div key={freq} className="relative z-10 flex flex-col items-center gap-1.5">
              <span className="font-mono-tabular text-[10px] text-slate-200">
                {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
              </span>
              <input
                type="range"
                aria-label={`Banda ${formatFrequencyLabel(freq)}`}
                min={EQ_MIN_DB}
                max={EQ_MAX_DB}
                step={0.5}
                value={val}
                onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                className="eq-vertical"
              />
              <span className="font-mono-tabular text-[10px] font-medium text-slate-300">
                {EQ_LABELS[idx]}
              </span>
            </div>
          );
        })}
      </div>

      {/* Quick EQ Preset Chips */}
      <div className="grid grid-cols-4 gap-1.5">
        {EQ_PRESETS.slice(0, 8).map((preset, idx) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-vu-band={String(idx % 10)}
              data-vu-active={active ? 'true' : 'false'}
              onClick={() => onSelectPreset(preset.id)}
              className={`vu-btn-border min-h-[34px] truncate rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? accentButtonClass
                  : 'bg-white/[0.03] text-slate-300 hover:bg-white/10'
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </div>
    </div>
  );
};
