import React, { useEffect, useRef } from 'react';
import type { ColorThemeId, VuModeId } from '../types/audio';
import { studioAudio } from '../utils/audioEngine';
import {
  EQ_LABELS,
  MilkDropVuModeId,
  PeakHoldState,
  computeLogBands,
  resolveBarColor,
  smoothBandLevels,
  stepPeakHold,
} from '../utils/eqLogic';

interface VuCanvasStageProps {
  mode: Exclude<VuModeId, MilkDropVuModeId>;
  colorTheme: ColorThemeId;
  customColor: string;
  isPlaying: boolean;
  coverUrl?: string;
  trackTitle: string;
}

export const VuCanvasStage: React.FC<VuCanvasStageProps> = ({
  mode,
  colorTheme,
  customColor,
  isPlaying,
  coverUrl,
  trackTitle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const propsRef = useRef({ mode, colorTheme, customColor, isPlaying, trackTitle });
  propsRef.current = { mode, colorTheme, customColor, isPlaying, trackTitle };

  useEffect(() => {
    if (!coverUrl) {
      coverImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      coverImgRef.current = img;
    };
    img.onerror = () => {
      coverImgRef.current = null;
    };
    img.src = coverUrl;
  }, [coverUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let smooth64 = new Array<number>(64).fill(0);
    let peak64: PeakHoldState = {
      peaks: new Array<number>(64).fill(0),
      holdTimers: new Array<number>(64).fill(0),
    };
    let needleL = 0;
    let needleR = 0;
    let vinylAngle = 0;
    let heartBeatRing = 0;
    const prev17 = new Array<number>(17).fill(0);
    const sparks: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      color: string;
    }> = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width * dpr));
      const h = Math.max(220, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawBackground = (w: number, h: number, dpr: number) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#04060b');
      grad.addColorStop(1, '#080c14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1;
      const step = 32 * dpr;
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    };

    let frameDt = 0.016;
    const getSampledBands = (count: number, freqData: Uint8Array, sampleRate: number, playing: boolean, tSec: number) => {
      const raw = computeLogBands(freqData, count, sampleRate, 2048);
      const targets = new Array<number>(count);
      for (let i = 0; i < count; i++) {
        const idle = 0.05 + 0.04 * Math.sin(tSec * 2.1 + i * 0.45);
        targets[i] = playing ? raw[i] : idle;
      }
      const next = smoothBandLevels(targets, smooth64, frameDt, 34, 10.5);
      for (let i = 0; i < count; i++) {
        smooth64[i] = next[i];
      }
      return next;
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      frameDt = dt;
      lastTime = now;
      const tSec = now * 0.001;
      const { mode: curMode, colorTheme: theme, customColor: custom, isPlaying: playing } = propsRef.current;

      const w = canvas.width;
      const h = canvas.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      drawBackground(w, h, dpr);
      const frame = studioAudio.getAnalysisFrame();

      if (curMode === 'bars-15-thin') {
        const count = 15;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.4, 0.8);
        const padX = 28 * dpr;
        const padY = 26 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2 - 16 * dpr;
        const slotW = availW / count;
        const barW = Math.max(3 * dpr, Math.min(10 * dpr, slotW * 0.34));

        for (let i = 0; i < count; i++) {
          const cx = padX + i * slotW + slotW / 2;
          const x = cx - barW / 2;
          const val = bands[i];
          const barH = Math.max(3 * dpr, val * availH);
          const y = padY + availH - barH;
          const color = resolveBarColor(theme, i, count, val, tSec, custom);

          // Thin background rail
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x, padY, barW, availH);

          // Dynamic thin bar
          ctx.fillStyle = color;
          ctx.fillRect(x, y, barW, barH);

          // Subtle floor reflection
          ctx.globalAlpha = 0.2;
          ctx.fillRect(x, padY + availH + 3 * dpr, barW, Math.min(14 * dpr, barH * 0.25));
          ctx.globalAlpha = 1;

          // Peak cap
          const py = padY + availH - peak64.peaks[i] * availH;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 1 * dpr, py - 2 * dpr, barW + 2 * dpr, 2.5 * dpr);
        }
      } else if (curMode === 'leds-thin') {
        const count = 24;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.35, 0.9);
        const padX = 22 * dpr;
        const padY = 22 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2;
        const slotW = availW / count;
        const ledW = Math.max(3 * dpr, Math.min(8 * dpr, slotW * 0.42));
        const rows = 26;
        const gapY = 2.5 * dpr;
        const ledH = (availH - gapY * (rows - 1)) / rows;

        for (let i = 0; i < count; i++) {
          const x = padX + i * slotW + (slotW - ledW) / 2;
          const lit = Math.round(bands[i] * rows);
          const peakRow = Math.min(rows - 1, Math.floor(peak64.peaks[i] * rows));
          for (let r = 0; r < rows; r++) {
            const y = padY + availH - (r + 1) * ledH - r * gapY;
            const ratio = (r + 1) / rows;
            if (r < lit || r === peakRow) {
              ctx.fillStyle = resolveBarColor(theme, i, count, ratio, tSec, custom);
              ctx.globalAlpha = r === peakRow && r >= lit ? 1 : 0.92;
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.06)';
              ctx.globalAlpha = 1;
            }
            ctx.beginPath();
            ctx.roundRect(x, y, ledW, Math.max(1.5, ledH), 2 * dpr);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else if (curMode === 'spectrum-rainbow') {
        const count = 48;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.35, 0.75);
        const padX = 18 * dpr;
        const padY = 24 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2;
        const stepW = availW / count;
        const barW = Math.max(2 * dpr, stepW * 0.72);

        for (let i = 0; i < count; i++) {
          const x = padX + i * stepW;
          const val = bands[i];
          const barH = val * availH;
          const hue = (i / count) * 320 + (theme === 'rainbow-dynamic' ? tSec * 55 : 0);
          const g = ctx.createLinearGradient(0, padY + availH, 0, padY + availH - barH);
          g.addColorStop(0, `hsla(${hue % 360}, 90%, 42%, 0.7)`);
          g.addColorStop(1, `hsl(${(hue + 35) % 360}, 98%, 62%)`);
          ctx.fillStyle = g;
          ctx.fillRect(x, padY + availH - barH, barW, barH);
        }

        // Smooth rainbow peak ribbon
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = padX + i * stepW + barW / 2;
          const y = padY + availH - peak64.peaks[i] * availH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.8 * dpr;
        ctx.stroke();
      } else if (curMode === 'classic') {
        // Dual analog stereo VU needle meters
        const targetL = playing ? frame.rmsLeft : 0.06 + 0.02 * Math.sin(tSec * 2);
        const targetR = playing ? frame.rmsRight : 0.06 + 0.02 * Math.cos(tSec * 2.1);
        needleL += (targetL - needleL) * (targetL > needleL ? 0.36 : 0.14);
        needleR += (targetR - needleR) * (targetR > needleR ? 0.36 : 0.14);

        const stackVertical = w < h * 1.15;
        const meterGap = 14 * dpr;
        const meterW = stackVertical
          ? Math.min(w - 36 * dpr, (h - 36 * dpr - meterGap) * 0.72)
          : Math.min((w - 56 * dpr - meterGap) / 2, h * 1.35);
        const meterH = stackVertical
          ? Math.min((h - 32 * dpr - meterGap) / 2, meterW * 0.65)
          : Math.min(h - 44 * dpr, meterW * 0.72);
        const startX = stackVertical ? (w - meterW) / 2 : (w - (meterW * 2 + meterGap)) / 2;
        const startY = stackVertical ? (h - (meterH * 2 + meterGap)) / 2 : (h - meterH) / 2;

        const channels = [
          { label: 'L · CANAL ESQUERDO', level: needleL, x: startX, y: startY },
          {
            label: 'R · CANAL DIREITO',
            level: needleR,
            x: stackVertical ? startX : startX + meterW + meterGap,
            y: stackVertical ? startY + meterH + meterGap : startY,
          },
        ];

        for (const ch of channels) {
          // Warm backlit vintage VU panel
          const panelGrad = ctx.createLinearGradient(ch.x, ch.y, ch.x, ch.y + meterH);
          panelGrad.addColorStop(0, '#f5e6c4');
          panelGrad.addColorStop(1, '#dec593');
          ctx.fillStyle = panelGrad;
          ctx.beginPath();
          ctx.roundRect(ch.x, ch.y, meterW, meterH, 10 * dpr);
          ctx.fill();

          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3 * dpr;
          ctx.stroke();

          const pivotX = ch.x + meterW / 2;
          const pivotY = ch.y + meterH * 0.92;
          const radius = meterH * 0.72;
          const startAng = -Math.PI * 0.78;
          const endAng = -Math.PI * 0.22;
          const redStartAng = -Math.PI * 0.38;

          // Scale arc
          ctx.beginPath();
          ctx.arc(pivotX, pivotY, radius, startAng, redStartAng);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pivotX, pivotY, radius, redStartAng, endAng);
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 3.5 * dpr;
          ctx.stroke();

          // Ticks
          const marks = ['-20', '-10', '-5', '0', '+3'];
          marks.forEach((m, idx) => {
            const ang = startAng + (endAng - startAng) * (idx / (marks.length - 1));
            const tx1 = pivotX + Math.cos(ang) * (radius - 7 * dpr);
            const ty1 = pivotY + Math.sin(ang) * (radius - 7 * dpr);
            const tx2 = pivotX + Math.cos(ang) * (radius + 4 * dpr);
            const ty2 = pivotY + Math.sin(ang) * (radius + 4 * dpr);
            ctx.beginPath();
            ctx.moveTo(tx1, ty1);
            ctx.lineTo(tx2, ty2);
            ctx.strokeStyle = idx >= 3 ? '#dc2626' : '#0f172a';
            ctx.lineWidth = 1.6 * dpr;
            ctx.stroke();

            const lx = pivotX + Math.cos(ang) * (radius - 18 * dpr);
            const ly = pivotY + Math.sin(ang) * (radius - 18 * dpr);
            ctx.fillStyle = idx >= 3 ? '#b91c1c' : '#1e293b';
            ctx.font = `700 ${Math.round(9 * dpr)}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(m, lx, ly);
          });

          // VU label
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 ${Math.round(11 * dpr)}px "Outfit", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('VU', pivotX, ch.y + meterH * 0.56);
          ctx.font = `600 ${Math.round(8.5 * dpr)}px "JetBrains Mono", monospace`;
          ctx.fillText(ch.label, pivotX, ch.y + meterH * 0.16);

          // Peak LED
          ctx.beginPath();
          ctx.arc(ch.x + meterW - 18 * dpr, ch.y + 18 * dpr, 4.5 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = ch.level > 0.82 ? '#ef4444' : '#451a1a';
          ctx.fill();

          // Needle
          const clamped = Math.min(1, Math.max(0, ch.level));
          const needleAng = startAng + (endAng - startAng) * clamped;
          ctx.beginPath();
          ctx.moveTo(pivotX, pivotY);
          ctx.lineTo(
            pivotX + Math.cos(needleAng) * (radius + 2 * dpr),
            pivotY + Math.sin(needleAng) * (radius + 2 * dpr)
          );
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pivotX, pivotY, 7 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = '#1e293b';
          ctx.fill();
        }
      } else if (curMode === 'square-thin' || curMode === 'square') {
        const isThin = curMode === 'square-thin';
        const cols = isThin ? 18 : 12;
        const rows = isThin ? 11 : 8;
        const bands = getSampledBands(cols, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.36, 0.85);

        const padX = 24 * dpr;
        const padY = 22 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2;
        const cellGap = (isThin ? 4 : 6) * dpr;
        const cellSize = Math.min(
          (availW - cellGap * (cols - 1)) / cols,
          (availH - cellGap * (rows - 1)) / rows
        );
        const gridW = cols * cellSize + (cols - 1) * cellGap;
        const gridH = rows * cellSize + (rows - 1) * cellGap;
        const startX = (w - gridW) / 2;
        const startY = (h - gridH) / 2;

        for (let c = 0; c < cols; c++) {
          const lit = Math.round(bands[c] * rows);
          const peakR = Math.min(rows - 1, Math.floor(peak64.peaks[c] * rows));
          for (let r = 0; r < rows; r++) {
            const x = startX + c * (cellSize + cellGap);
            const y = startY + gridH - (r + 1) * cellSize - r * cellGap;
            const active = r < lit || r === peakR;
            const color = resolveBarColor(theme, c, cols, (r + 1) / rows, tSec, custom);

            if (isThin) {
              ctx.strokeStyle = active ? color : 'rgba(255,255,255,0.08)';
              ctx.lineWidth = (active ? 1.8 : 1) * dpr;
              ctx.strokeRect(x, y, cellSize, cellSize);
              if (active) {
                ctx.fillStyle = color;
                ctx.globalAlpha = r === peakR && r >= lit ? 0.85 : 0.25;
                ctx.fillRect(x + 2 * dpr, y + 2 * dpr, cellSize - 4 * dpr, cellSize - 4 * dpr);
                ctx.globalAlpha = 1;
              }
            } else {
              ctx.fillStyle = active ? color : 'rgba(255,255,255,0.06)';
              ctx.beginPath();
              ctx.roundRect(x, y, cellSize, cellSize, 4 * dpr);
              ctx.fill();
            }
          }
        }
      } else if (curMode === 'album-cover') {
        const bands = getSampledBands(48, frame.freqData, frame.sampleRate, playing, tSec);
        const bass = (bands[0] + bands[1] + bands[2]) / 3;
        if (playing) vinylAngle += dt * (0.45 + bass * 0.75);

        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.23 * (1 + bass * 0.08);

        // Radial VU ring around album cover
        const spokes = 48;
        for (let i = 0; i < spokes; i++) {
          const ang = (i / spokes) * Math.PI * 2 - Math.PI / 2;
          const val = bands[i];
          const len = val * Math.min(w, h) * 0.22;
          const x1 = cx + Math.cos(ang) * (baseR + 8 * dpr);
          const y1 = cy + Math.sin(ang) * (baseR + 8 * dpr);
          const x2 = cx + Math.cos(ang) * (baseR + 8 * dpr + len);
          const y2 = cy + Math.sin(ang) * (baseR + 8 * dpr + len);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = resolveBarColor(theme, i, spokes, val, tSec, custom);
          ctx.lineWidth = 3.5 * dpr;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.lineCap = 'butt';

        // Album cover circle
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        ctx.translate(cx, cy);
        ctx.rotate(vinylAngle * 0.35);
        if (coverImgRef.current) {
          ctx.drawImage(coverImgRef.current, -baseR, -baseR, baseR * 2, baseR * 2);
        } else {
          const g = ctx.createRadialGradient(0, 0, baseR * 0.1, 0, 0, baseR);
          g.addColorStop(0, '#0ea5e9');
          g.addColorStop(0.5, '#1e293b');
          g.addColorStop(1, '#090d16');
          ctx.fillStyle = g;
          ctx.fillRect(-baseR, -baseR, baseR * 2, baseR * 2);
        }
        ctx.restore();

        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        // Center spindle
        ctx.beginPath();
        ctx.arc(cx, cy, 8 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#05070b';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.stroke();
      } else if (curMode === 'analysis') {
        const bins = 64;
        const bands = getSampledBands(bins, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.5, 0.65);

        const padL = 42 * dpr;
        const padR = 20 * dpr;
        const padT = 22 * dpr;
        const padB = 26 * dpr;
        const gw = w - padL - padR;
        const gh = h - padT - padB;

        // dB grid lines
        const dbLabels = ['0 dB', '-12 dB', '-24 dB', '-48 dB'];
        ctx.font = `${Math.round(9 * dpr)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'right';
        for (let g = 0; g < dbLabels.length; g++) {
          const y = padT + (gh * g) / (dbLabels.length - 1);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + gw, y);
          ctx.stroke();
          ctx.fillStyle = '#64748b';
          ctx.fillText(dbLabels[g], padL - 6 * dpr, y + 3 * dpr);
        }

        // Area curve
        ctx.beginPath();
        for (let i = 0; i < bins; i++) {
          const x = padL + (i / (bins - 1)) * gw;
          const y = padT + gh - bands[i] * gh;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(padL + gw, padT + gh);
        ctx.lineTo(padL, padT + gh);
        ctx.closePath();

        const areaGrad = ctx.createLinearGradient(padL, 0, padL + gw, 0);
        if (theme === 'rainbow' || theme === 'rainbow-dynamic') {
          areaGrad.addColorStop(0, 'rgba(239,68,68,0.28)');
          areaGrad.addColorStop(0.25, 'rgba(245,158,11,0.28)');
          areaGrad.addColorStop(0.5, 'rgba(16,185,129,0.28)');
          areaGrad.addColorStop(0.75, 'rgba(6,182,212,0.28)');
          areaGrad.addColorStop(1, 'rgba(168,85,247,0.28)');
        } else {
          const c = resolveBarColor(theme, 0, 1, 0.6, tSec, custom);
          areaGrad.addColorStop(0, c);
          areaGrad.addColorStop(1, c);
        }
        ctx.globalAlpha = theme === 'rainbow' || theme === 'rainbow-dynamic' ? 1 : 0.25;
        ctx.fillStyle = areaGrad;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Crisp live spectrum line
        ctx.beginPath();
        for (let i = 0; i < bins; i++) {
          const x = padL + (i / (bins - 1)) * gw;
          const y = padT + gh - bands[i] * gh;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = resolveBarColor(theme, 3, 10, 0.8, tSec, custom);
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        // Peak hold dashed trace
        ctx.beginPath();
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        for (let i = 0; i < bins; i++) {
          const x = padL + (i / (bins - 1)) * gw;
          const y = padT + gh - peak64.peaks[i] * gh;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.2 * dpr;
        ctx.stroke();
        ctx.setLineDash([]);

        // Find dominant peak bin for technical readout
        let maxIdx = 0;
        for (let i = 1; i < bins; i++) {
          if (bands[i] > bands[maxIdx]) maxIdx = i;
        }
        const approxHz = Math.round(28 * Math.pow(16500 / 28, maxIdx / (bins - 1)));
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'right';
        ctx.fillText(`PICO DOMINANTE: ${approxHz} Hz`, padL + gw, padT + 12 * dpr);

        const freqMarks = ['32Hz', '125Hz', '500Hz', '2kHz', '8kHz', '16kHz'];
        ctx.textAlign = 'center';
        ctx.fillStyle = '#64748b';
        freqMarks.forEach((lbl, idx) => {
          const x = padL + (gw * idx) / (freqMarks.length - 1);
          ctx.fillText(lbl, x, h - 7 * dpr);
        });
      } else if (curMode === 'band-dancer') {
        // Animated stage with spotlights, rear equalizer, band silhouettes, and dynamic dancer
        const bands = getSampledBands(16, frame.freqData, frame.sampleRate, playing, tSec);
        const bass = (bands[0] + bands[1] + bands[2]) / 3;
        const mid = (bands[5] + bands[6] + bands[7]) / 3;
        const high = (bands[12] + bands[13] + bands[14]) / 3;

        // Stage lights from ceiling
        for (let l = 0; l < 4; l++) {
          const lx = w * (0.18 + l * 0.21);
          const sway = Math.sin(tSec * (1.2 + l * 0.3)) * (0.12 + bass * 0.15);
          const beamColor = resolveBarColor(theme, l * 4, 16, 0.7, tSec, custom);
          const beam = ctx.createLinearGradient(lx, 0, lx + sway * w, h * 0.85);
          beam.addColorStop(0, beamColor);
          beam.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.12 + bass * 0.18;
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(lx - 8 * dpr, 0);
          ctx.lineTo(lx + 8 * dpr, 0);
          ctx.lineTo(lx + sway * w + 65 * dpr, h * 0.88);
          ctx.lineTo(lx + sway * w - 65 * dpr, h * 0.88);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Stage backdrop spectrum bars
        const floorY = h * 0.82;
        const barW = (w * 0.82) / 16;
        const barStart = w * 0.09;
        for (let i = 0; i < 16; i++) {
          const bh = bands[i] * (h * 0.45);
          ctx.fillStyle = resolveBarColor(theme, i, 16, bands[i], tSec, custom);
          ctx.globalAlpha = 0.32;
          ctx.fillRect(barStart + i * barW + 2 * dpr, floorY - bh, barW - 4 * dpr, bh);
        }
        ctx.globalAlpha = 1;

        // Stage floor horizon
        ctx.strokeStyle = resolveBarColor(theme, 6, 16, bass, tSec, custom);
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.moveTo(w * 0.06, floorY);
        ctx.lineTo(w * 0.94, floorY);
        ctx.stroke();

        // Left: Drummer & Drum Kit reacting to bass/high
        const drumX = w * 0.22;
        const kickPulse = 1 + bass * 0.14;
        ctx.strokeStyle = '#cbd5e1';
        ctx.fillStyle = '#0f172a';
        ctx.lineWidth = 2.5 * dpr;
        // Kick drum
        ctx.beginPath();
        ctx.arc(drumX, floorY - 22 * dpr, 22 * dpr * kickPulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Cymbal reacting to high hats
        ctx.beginPath();
        ctx.moveTo(drumX - 36 * dpr, floorY - 56 * dpr - high * 6 * dpr);
        ctx.lineTo(drumX - 10 * dpr, floorY - 52 * dpr + high * 6 * dpr);
        ctx.stroke();
        // Drummer torso & hitting arms
        const armBeat = Math.sin(tSec * (playing ? 12 : 3)) * (0.4 + high * 0.8);
        ctx.beginPath();
        ctx.arc(drumX, floorY - 62 * dpr, 9 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(drumX, floorY - 52 * dpr);
        ctx.lineTo(drumX - 18 * dpr, floorY - 38 * dpr + armBeat * 10 * dpr);
        ctx.moveTo(drumX, floorY - 52 * dpr);
        ctx.lineTo(drumX + 18 * dpr, floorY - 38 * dpr - armBeat * 10 * dpr);
        ctx.strokeStyle = '#e2e8f0';
        ctx.stroke();

        // Right: Guitarist / Bassist
        const gtrX = w * 0.78;
        const gtrBob = Math.abs(Math.sin(tSec * (playing ? 6 : 2))) * (4 + mid * 14) * dpr;
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(gtrX, floorY - 82 * dpr - gtrBob, 9 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3 * dpr;
        ctx.beginPath();
        // Spine & legs
        ctx.moveTo(gtrX, floorY - 72 * dpr - gtrBob);
        ctx.lineTo(gtrX, floorY - 36 * dpr - gtrBob * 0.5);
        ctx.lineTo(gtrX - 12 * dpr, floorY);
        ctx.moveTo(gtrX, floorY - 36 * dpr - gtrBob * 0.5);
        ctx.lineTo(gtrX + 14 * dpr, floorY);
        ctx.stroke();
        // Guitar body & neck
        ctx.strokeStyle = resolveBarColor(theme, 12, 16, mid, tSec, custom);
        ctx.lineWidth = 4.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(gtrX - 24 * dpr, floorY - 52 * dpr - gtrBob);
        ctx.lineTo(gtrX + 20 * dpr, floorY - 40 * dpr - gtrBob);
        ctx.stroke();

        // Center: Energetic Articulated Dancer grooving to the music!
        const cx = w * 0.5;
        const grooveSpeed = playing ? 7.5 : 2.2;
        const bounce = Math.abs(Math.sin(tSec * grooveSpeed)) * (6 + bass * 22) * dpr;
        const hipX = cx + Math.sin(tSec * grooveSpeed * 0.5) * (8 + mid * 16) * dpr;
        const hipY = floorY - 46 * dpr - bounce;
        const shoulderY = hipY - 34 * dpr;
        const headY = shoulderY - 14 * dpr;
        const dancerColor = resolveBarColor(theme, 8, 16, 0.9, tSec, custom);

        ctx.strokeStyle = dancerColor;
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 4 * dpr;
        ctx.lineCap = 'round';

        // Head
        ctx.beginPath();
        ctx.arc(hipX + Math.sin(tSec * grooveSpeed * 0.5) * 4 * dpr, headY, 10 * dpr, 0, Math.PI * 2);
        ctx.fill();

        // Torso
        ctx.beginPath();
        ctx.moveTo(hipX, shoulderY);
        ctx.lineTo(hipX, hipY);
        ctx.stroke();

        // Dancing Arms
        const armL = Math.sin(tSec * grooveSpeed) * (18 + high * 24) * dpr;
        const armR = Math.cos(tSec * grooveSpeed) * (18 + mid * 24) * dpr;
        ctx.beginPath();
        ctx.moveTo(hipX, shoulderY + 4 * dpr);
        ctx.lineTo(hipX - 22 * dpr, shoulderY - 6 * dpr + armL);
        ctx.lineTo(hipX - 34 * dpr, shoulderY - 22 * dpr - armL * 0.5);
        ctx.moveTo(hipX, shoulderY + 4 * dpr);
        ctx.lineTo(hipX + 22 * dpr, shoulderY - 6 * dpr + armR);
        ctx.lineTo(hipX + 34 * dpr, shoulderY - 22 * dpr - armR * 0.5);
        ctx.stroke();

        // Dancing Legs
        const kneeShift = Math.sin(tSec * grooveSpeed) * (8 + bass * 12) * dpr;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(hipX - 14 * dpr + kneeShift, floorY - 22 * dpr);
        ctx.lineTo(cx - 16 * dpr, floorY);
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(hipX + 14 * dpr + kneeShift, floorY - 22 * dpr);
        ctx.lineTo(cx + 16 * dpr, floorY);
        ctx.stroke();
        ctx.lineCap = 'butt';
      } else if (curMode === 'wave') {
        const td = frame.timeData;
        const midY = h / 2;

        // Center reference axis
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();

        // 3 layered harmonic traces
        const layers = [
          { alpha: 0.25, offset: -6, width: 4 * dpr, colorIdx: 2 },
          { alpha: 0.35, offset: 6, width: 3 * dpr, colorIdx: 7 },
          { alpha: 1.0, offset: 0, width: 2.2 * dpr, colorIdx: 4 },
        ];
        for (const layer of layers) {
          ctx.beginPath();
          const step = Math.max(1, Math.floor(td.length / 240));
          for (let i = 0; i < td.length; i += step) {
            const x = (i / (td.length - 1)) * w;
            const norm = playing ? (td[i] - 128) / 128 : Math.sin(tSec * 3 + i * 0.04) * 0.08;
            const y = midY + norm * (h * 0.42) + layer.offset * dpr * Math.sin(tSec * 2);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.globalAlpha = layer.alpha;
          ctx.strokeStyle = resolveBarColor(theme, layer.colorIdx, 10, 0.75, tSec, custom);
          ctx.lineWidth = layer.width;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (curMode === '3d-thin-edges' || curMode === '3d-solid') {
        const isWireframe = curMode === '3d-thin-edges';
        const count = 16;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);

        // 3D perspective floor grid
        const horizonY = h * 0.36;
        const floorBottomY = h * 0.92;
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1 * dpr;
        for (let r = 0; r <= 5; r++) {
          const p = r / 5;
          const y = horizonY + (floorBottomY - horizonY) * (p * p);
          ctx.beginPath();
          ctx.moveTo(w * 0.05, y);
          ctx.lineTo(w * 0.95, y);
          ctx.stroke();
        }

        const totalSpan = w * 0.78;
        const startX = (w - totalSpan) / 2;
        const slot = totalSpan / count;
        const barW = slot * 0.66;
        const depthX = 11 * dpr;
        const depthY = -9 * dpr;
        const baseY = h * 0.84;
        const maxH = h * 0.56;

        for (let i = 0; i < count; i++) {
          const x = startX + i * slot;
          const val = bands[i];
          const bh = Math.max(8 * dpr, val * maxH);
          const topY = baseY - bh;
          const baseColor = resolveBarColor(theme, i, count, val, tSec, custom);

          if (isWireframe) {
            ctx.strokeStyle = baseColor;
            ctx.lineWidth = 1.4 * dpr;
            // Front rectangle
            ctx.strokeRect(x, topY, barW, bh);
            // Back rectangle
            ctx.globalAlpha = 0.55;
            ctx.strokeRect(x + depthX, topY + depthY, barW, bh);
            // Connecting 3D edges
            ctx.beginPath();
            ctx.moveTo(x, topY);
            ctx.lineTo(x + depthX, topY + depthY);
            ctx.moveTo(x + barW, topY);
            ctx.lineTo(x + barW + depthX, topY + depthY);
            ctx.moveTo(x + barW, baseY);
            ctx.lineTo(x + barW + depthX, baseY + depthY);
            ctx.moveTo(x, baseY);
            ctx.lineTo(x + depthX, baseY + depthY);
            ctx.stroke();
            ctx.globalAlpha = 1;
          } else {
            // 3D solid extruded pillar
            // Top face
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.moveTo(x, topY);
            ctx.lineTo(x + depthX, topY + depthY);
            ctx.lineTo(x + barW + depthX, topY + depthY);
            ctx.lineTo(x + barW, topY);
            ctx.closePath();
            ctx.fill();

            // Right side face (darker)
            ctx.fillStyle = baseColor;
            ctx.globalAlpha = 0.52;
            ctx.beginPath();
            ctx.moveTo(x + barW, topY);
            ctx.lineTo(x + barW + depthX, topY + depthY);
            ctx.lineTo(x + barW + depthX, baseY + depthY);
            ctx.lineTo(x + barW, baseY);
            ctx.closePath();
            ctx.fill();

            // Front face
            ctx.globalAlpha = 0.92;
            ctx.fillRect(x, topY, barW, bh);

            // Floor reflection
            ctx.globalAlpha = 0.16;
            ctx.fillRect(x, baseY + 3 * dpr, barW, Math.min(20 * dpr, bh * 0.28));
            ctx.globalAlpha = 1;
          }
        }
      } else if (curMode === 'meter-7') {
        const count = 7;
        const labels = ['SUB', 'BASS', 'LOW-M', 'MID', 'HI-M', 'PRES', 'AIR'];
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.45, 0.75);

        const padX = 28 * dpr;
        const padT = 24 * dpr;
        const padB = 34 * dpr;
        const availW = w - padX * 2;
        const availH = h - padT - padB;
        const gap = 14 * dpr;
        const colW = (availW - gap * (count - 1)) / count;
        const segs = 18;
        const segGap = 2.5 * dpr;
        const segH = (availH - segGap * (segs - 1)) / segs;

        for (let i = 0; i < count; i++) {
          const x = padX + i * (colW + gap);
          const lit = Math.round(bands[i] * segs);
          const peakRow = Math.min(segs - 1, Math.floor(peak64.peaks[i] * segs));

          for (let s = 0; s < segs; s++) {
            const y = padT + availH - (s + 1) * segH - s * segGap;
            const ratio = (s + 1) / segs;
            if (s < lit || s === peakRow) {
              ctx.fillStyle = resolveBarColor(theme, i, count, ratio, tSec, custom);
              ctx.globalAlpha = s === peakRow && s >= lit ? 1 : 0.92;
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.06)';
              ctx.globalAlpha = 1;
            }
            ctx.fillRect(x, y, colW, Math.max(2, segH));
          }

          ctx.globalAlpha = 1;
          ctx.fillStyle = '#94a3b8';
          ctx.font = `600 ${Math.round(9.5 * dpr)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(labels[i], x + colW / 2, h - 14 * dpr);
          const db = Math.round((bands[i] - 1) * 48);
          ctx.fillStyle = '#cbd5e1';
          ctx.font = `${Math.round(8.5 * dpr)}px "JetBrains Mono", monospace`;
          ctx.fillText(`${db}dB`, x + colW / 2, padT - 7 * dpr);
        }
      } else if (curMode === 'bars-30-thin') {
        const count = 30;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.36, 0.85);
        const padX = 20 * dpr;
        const padY = 24 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2 - 14 * dpr;
        const slotW = availW / count;
        const barW = Math.max(2 * dpr, Math.min(5.5 * dpr, slotW * 0.38));

        for (let i = 0; i < count; i++) {
          const cx = padX + i * slotW + slotW / 2;
          const x = cx - barW / 2;
          const val = bands[i];
          const barH = Math.max(2.5 * dpr, val * availH);
          const y = padY + availH - barH;
          const color = resolveBarColor(theme, i, count, val, tSec, custom);

          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fillRect(x, padY, barW, availH);

          ctx.fillStyle = color;
          ctx.fillRect(x, y, barW, barH);

          ctx.globalAlpha = 0.22;
          ctx.fillRect(x, padY + availH + 2.5 * dpr, barW, Math.min(12 * dpr, barH * 0.22));
          ctx.globalAlpha = 1;

          const py = padY + availH - peak64.peaks[i] * availH;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 0.5 * dpr, py - 2 * dpr, barW + 1 * dpr, 2 * dpr);
        }
      } else if (curMode === 'bars-17-spark') {
        const count = 17;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.38, 0.8);
        const padX = 24 * dpr;
        const padT = 36 * dpr;
        const padB = 22 * dpr;
        const availW = w - padX * 2;
        const availH = h - padT - padB;
        const slotW = availW / count;
        const barW = Math.max(4 * dpr, Math.min(14 * dpr, slotW * 0.46));

        for (let i = 0; i < count; i++) {
          const cx = padX + i * slotW + slotW / 2;
          const x = cx - barW / 2;
          const val = bands[i];
          const barH = Math.max(3 * dpr, val * availH);
          const y = padT + availH - barH;
          const color = resolveBarColor(theme, i, count, val, tSec, custom);

          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fillRect(x, padT, barW, availH);

          const grad = ctx.createLinearGradient(0, padT + availH, 0, y);
          grad.addColorStop(0, color);
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = color;
          ctx.fillRect(x, y, barW, barH);

          // Glowing spark cap at bar tip
          ctx.fillStyle = '#fffbeb';
          ctx.fillRect(x - 1 * dpr, y - 2 * dpr, barW + 2 * dpr, 2.5 * dpr);

          // Peak cap
          const py = padT + availH - peak64.peaks[i] * availH;
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(x, py - 1.5 * dpr, barW, 1.5 * dpr);

          // Spawn flying sparks on transients or energetic peaks
          const delta = val - (prev17[i] ?? 0);
          prev17[i] = val;
          if ((playing && (delta > 0.032 || (val > 0.55 && Math.random() < 0.28))) || (!playing && Math.random() < 0.03)) {
            const burst = playing ? (delta > 0.06 ? 3 : 1) : 1;
            for (let k = 0; k < burst; k++) {
              if (sparks.length < 150) {
                sparks.push({
                  x: cx + (Math.random() - 0.5) * barW,
                  y: y - 2 * dpr,
                  vx: (Math.random() - 0.5) * 68 * dpr,
                  vy: -(55 + Math.random() * 120 + val * 85) * dpr,
                  life: 0,
                  maxLife: 0.42 + Math.random() * 0.48,
                  color,
                });
              }
            }
          }
        }

        // Update and draw flying spark particles with gravity & tail
        for (let s = sparks.length - 1; s >= 0; s--) {
          const sp = sparks[s];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(s, 1);
            continue;
          }
          sp.vy += 240 * dpr * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          const alpha = 1 - sp.life / sp.maxLife;
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 1.8 * dpr;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.6 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (curMode === 'spectrum') {
        const count = 40;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.36, 0.78);
        const padX = 22 * dpr;
        const padT = 22 * dpr;
        const padB = 26 * dpr;
        const availW = w - padX * 2;
        const availH = h - padT - padB;
        const stepW = availW / count;
        const barW = Math.max(2.5 * dpr, stepW * 0.7);

        // Subtle horizontal reference grid
        for (let g = 1; g <= 3; g++) {
          const gy = padT + (availH * g) / 4;
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padX, gy);
          ctx.lineTo(padX + availW, gy);
          ctx.stroke();
        }

        for (let i = 0; i < count; i++) {
          const x = padX + i * stepW;
          const val = bands[i];
          const barH = Math.max(2 * dpr, val * availH);
          const col = resolveBarColor(theme, i, count, val, tSec, custom);

          const grad = ctx.createLinearGradient(0, padT + availH, 0, padT + availH - barH);
          grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
          grad.addColorStop(0.25, col);
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.88;
          ctx.fillRect(x, padT + availH - barH, barW, barH);

          ctx.globalAlpha = 1;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, padT + availH - barH, barW, 2 * dpr);
        }

        // Crisp peak ribbon
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const px = padX + i * stepW + barW / 2;
          const py = padT + availH - peak64.peaks[i] * availH;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = resolveBarColor(theme, 20, count, 0.9, tSec, custom);
        ctx.lineWidth = 1.6 * dpr;
        ctx.stroke();
      } else if (curMode === 'heart') {
        const bands = getSampledBands(32, frame.freqData, frame.sampleRate, playing, tSec);
        const bass = (bands[0] + bands[1] + bands[2]) / 3;
        const mid = (bands[8] + bands[9] + bands[10]) / 3;
        if (bass > 0.56) {
          heartBeatRing = Math.max(heartBeatRing, 0.95);
        } else {
          heartBeatRing = Math.max(0, heartBeatRing - dt * 1.4);
        }

        const cx = w / 2;
        const cy = h * 0.49;
        const baseScale = Math.min(w, h) * 0.0125;
        const pulse = 1 + bass * 0.24 + Math.sin(tSec * (playing ? 8 : 2.6)) * 0.04;

        const traceHeartPath = (scaleMul: number, offsetY = 0) => {
          const s = baseScale * scaleMul;
          ctx.beginPath();
          for (let t = 0; t <= Math.PI * 2 + 0.05; t += 0.08) {
            const hx = 16 * Math.pow(Math.sin(t), 3);
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
            const px = cx + hx * s;
            const py = cy + offsetY + hy * s;
            if (t === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        // Radial VU spectrum halo around the heart
        const haloRadius = Math.min(w, h) * 0.34;
        for (let i = 0; i < 32; i++) {
          const ang = (i / 32) * Math.PI * 2 - Math.PI / 2;
          const val = bands[i];
          const r1 = haloRadius * (0.94 + bass * 0.06);
          const r2 = r1 + val * Math.min(w, h) * 0.12;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
          ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
          ctx.strokeStyle = resolveBarColor(theme, i, 32, val, tSec, custom);
          ctx.lineWidth = 3 * dpr;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.lineCap = 'butt';

        // Expanding heartbeat shockwave outline
        if (heartBeatRing > 0.05) {
          traceHeartPath(pulse + (1 - heartBeatRing) * 0.42);
          ctx.strokeStyle = resolveBarColor(theme, 4, 16, 0.9, tSec, custom);
          ctx.globalAlpha = heartBeatRing * 0.65;
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Main pulsing heart body
        traceHeartPath(pulse);
        const heartColorA = resolveBarColor(theme, 0, 10, 0.85, tSec, custom);
        const heartColorB = resolveBarColor(theme, 6, 10, 0.95, tSec, custom);
        const hGrad = ctx.createRadialGradient(cx, cy - 10 * dpr, 4 * dpr, cx, cy, baseScale * 18 * pulse);
        hGrad.addColorStop(0, '#ffffff');
        hGrad.addColorStop(0.28, heartColorA);
        hGrad.addColorStop(1, heartColorB);
        ctx.globalAlpha = 0.28 + mid * 0.25;
        ctx.fillStyle = hGrad;
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.strokeStyle = heartColorA;
        ctx.lineWidth = 3 * dpr;
        ctx.stroke();

        // Inner live heartbeat waveform across the heart center
        ctx.save();
        traceHeartPath(pulse * 0.94);
        ctx.clip();
        const td = frame.timeData;
        ctx.beginPath();
        const waveW = baseScale * 34 * pulse;
        const step = Math.max(1, Math.floor(td.length / 90));
        for (let i = 0; i < td.length; i += step) {
          const x = cx - waveW / 2 + (i / (td.length - 1)) * waveW;
          const amp = playing ? (td[i] - 128) / 128 : Math.sin(tSec * 4 + i * 0.08) * 0.12;
          const y = cy + amp * (baseScale * 8 * pulse);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
        ctx.restore();
      } else if (curMode === 'clocks') {
        const bands = getSampledBands(24, frame.freqData, frame.sampleRate, playing, tSec);
        const targetL = playing ? frame.rmsLeft : 0.08 + 0.04 * Math.sin(tSec * 2.1);
        const targetR = playing ? frame.rmsRight : 0.08 + 0.04 * Math.cos(tSec * 2.1);
        needleL += (targetL - needleL) * (targetL > needleL ? 0.42 : 0.14);
        needleR += (targetR - needleR) * (targetR > needleR ? 0.42 : 0.14);

        const stackVertical = w < h * 1.15;
        const gap = 18 * dpr;
        const radius = stackVertical
          ? Math.min((w - 50 * dpr) / 2, (h - 40 * dpr - gap) / 4)
          : Math.min((w - 64 * dpr - gap) / 4, (h - 46 * dpr) / 2);

        const c1x = stackVertical ? w / 2 : w / 2 - radius - gap / 2;
        const c1y = stackVertical ? h / 2 - radius - gap / 2 : h / 2;
        const c2x = stackVertical ? w / 2 : w / 2 + radius + gap / 2;
        const c2y = stackVertical ? h / 2 + radius + gap / 2 : h / 2;

        const nowDate = new Date();
        const ms = nowDate.getMilliseconds();
        const sec = nowDate.getSeconds() + ms / 1000;
        const min = nowDate.getMinutes() + sec / 60;
        const hr = (nowDate.getHours() % 12) + min / 60;

        // Clock 1: Analog-Digital Time Clock with Radial VU Ring
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2 - Math.PI / 2;
          const val = bands[i];
          const rIn = radius * 0.88;
          const rOut = rIn + val * (radius * 0.24);
          ctx.beginPath();
          ctx.moveTo(c1x + Math.cos(ang) * rIn, c1y + Math.sin(ang) * rIn);
          ctx.lineTo(c1x + Math.cos(ang) * rOut, c1y + Math.sin(ang) * rOut);
          ctx.strokeStyle = resolveBarColor(theme, i, 24, val, tSec, custom);
          ctx.lineWidth = 2.6 * dpr;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(c1x, c1y, radius * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        for (let m = 0; m < 12; m++) {
          const ang = (m / 12) * Math.PI * 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(c1x + Math.cos(ang) * radius * 0.72, c1y + Math.sin(ang) * radius * 0.72);
          ctx.lineTo(c1x + Math.cos(ang) * radius * 0.8, c1y + Math.sin(ang) * radius * 0.8);
          ctx.strokeStyle = m % 3 === 0 ? '#ffffff' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = (m % 3 === 0 ? 2.4 : 1.4) * dpr;
          ctx.stroke();
        }

        const drawHand = (cxp: number, cyp: number, ang: number, len: number, width: number, col: string) => {
          ctx.beginPath();
          ctx.moveTo(cxp, cyp);
          ctx.lineTo(cxp + Math.cos(ang) * len, cyp + Math.sin(ang) * len);
          ctx.strokeStyle = col;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.lineCap = 'butt';
        };

        drawHand(c1x, c1y, (hr / 12) * Math.PI * 2 - Math.PI / 2, radius * 0.46, 3.2 * dpr, '#e2e8f0');
        drawHand(c1x, c1y, (min / 60) * Math.PI * 2 - Math.PI / 2, radius * 0.66, 2.2 * dpr, '#f8fafc');
        drawHand(c1x, c1y, (sec / 60) * Math.PI * 2 - Math.PI / 2, radius * 0.73, 1.5 * dpr, resolveBarColor(theme, 2, 10, 0.9, tSec, custom));

        ctx.beginPath();
        ctx.arc(c1x, c1y, 4 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        const hh = String(nowDate.getHours()).padStart(2, '0');
        const mm = String(nowDate.getMinutes()).padStart(2, '0');
        const ss = String(nowDate.getSeconds()).padStart(2, '0');
        ctx.fillStyle = '#cbd5e1';
        ctx.font = `600 ${Math.round(9.5 * dpr)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`${hh}:${mm}:${ss}`, c1x, c1y + radius * 0.42);

        // Clock 2: Dual-Needle Stereo Audio VU Chronometer
        ctx.beginPath();
        ctx.arc(c2x, c2y, radius * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        const arcStart = -Math.PI * 1.15;
        const arcEnd = Math.PI * 0.15;
        for (let t = 0; t <= 16; t++) {
          const frac = t / 16;
          const ang = arcStart + (arcEnd - arcStart) * frac;
          const activeTick = frac <= Math.max(needleL, needleR);
          ctx.beginPath();
          ctx.moveTo(c2x + Math.cos(ang) * radius * 0.7, c2y + Math.sin(ang) * radius * 0.7);
          ctx.lineTo(c2x + Math.cos(ang) * radius * 0.8, c2y + Math.sin(ang) * radius * 0.8);
          ctx.strokeStyle = activeTick
            ? resolveBarColor(theme, t, 17, frac, tSec, custom)
            : 'rgba(255,255,255,0.2)';
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();
        }

        const angL = arcStart + (arcEnd - arcStart) * Math.min(1, needleL);
        const angR = arcStart + (arcEnd - arcStart) * Math.min(1, needleR);
        drawHand(c2x, c2y, angL, radius * 0.68, 2.6 * dpr, resolveBarColor(theme, 2, 10, needleL, tSec, custom));
        drawHand(c2x, c2y, angR, radius * 0.56, 2.4 * dpr, resolveBarColor(theme, 8, 10, needleR, tSec, custom));

        ctx.beginPath();
        ctx.arc(c2x, c2y, 4.5 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        const avgDb = Math.round(((needleL + needleR) * 0.5 - 1) * 36);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `700 ${Math.round(9.5 * dpr)}px "JetBrains Mono", monospace`;
        ctx.fillText(`VU ${avgDb >= 0 ? '+' : ''}${avgDb} dB`, c2x, c2y + radius * 0.36);
        ctx.fillStyle = '#64748b';
        ctx.font = `600 ${Math.round(8 * dpr)}px "JetBrains Mono", monospace`;
        ctx.fillText('L / R CRONÔMETRO', c2x, c2y + radius * 0.52);
      } else if (curMode === 'leds-30-dynamic' || curMode === 'leds' || curMode === 'leds-separated') {
        const is30 = curMode === 'leds-30-dynamic';
        const isSep = curMode === 'leds-separated';
        const count = is30 ? 30 : isSep ? 12 : 16;
        const rows = is30 ? 24 : isSep ? 14 : 18;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.34, 0.9);

        const padX = (isSep ? 26 : 20) * dpr;
        const padY = 22 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2;
        const slotW = availW / count;
        const ledW = is30
          ? Math.max(2.5 * dpr, Math.min(6 * dpr, slotW * 0.48))
          : isSep
          ? Math.max(8 * dpr, Math.min(26 * dpr, slotW * 0.46))
          : Math.max(6 * dpr, Math.min(20 * dpr, slotW * 0.66));
        const gapY = (isSep ? 4 : 2.5) * dpr;
        const ledH = Math.max(1.5, (availH - gapY * (rows - 1)) / rows);

        for (let i = 0; i < count; i++) {
          const x = padX + i * slotW + (slotW - ledW) / 2;
          if (isSep) {
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(x - 4 * dpr, padY - 5 * dpr, ledW + 8 * dpr, availH + 10 * dpr, 5 * dpr);
            ctx.fill();
            ctx.stroke();
          }

          const exactLit = bands[i] * rows;
          const fullLit = Math.floor(exactLit);
          const fracLit = exactLit - fullLit;
          const peakRow = Math.min(rows - 1, Math.floor(peak64.peaks[i] * rows));

          for (let r = 0; r < rows; r++) {
            const y = padY + availH - (r + 1) * ledH - r * gapY;
            const ratio = (r + 1) / rows;
            const isPeak = r === peakRow && peak64.peaks[i] > 0.03;

            if (r < fullLit || isPeak) {
              ctx.fillStyle = isPeak && r >= fullLit ? '#ffffff' : resolveBarColor(theme, i, count, ratio, tSec, custom);
              ctx.globalAlpha = isPeak && r >= fullLit ? 0.96 : 0.94;
            } else if (r === fullLit && fracLit > 0.08) {
              ctx.fillStyle = resolveBarColor(theme, i, count, ratio, tSec, custom);
              ctx.globalAlpha = 0.15 + fracLit * 0.8;
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.06)';
              ctx.globalAlpha = 1;
            }
            ctx.beginPath();
            ctx.roundRect(x, y, ledW, ledH, (isSep ? 4 : 2) * dpr);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else if (curMode === 'bars-20' || curMode === 'bars-20-classic') {
        const isClassic = curMode === 'bars-20-classic';
        const count = 20;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.38, 0.82);

        const padL = (isClassic ? 38 : 24) * dpr;
        const padR = 22 * dpr;
        const padT = 22 * dpr;
        const padB = 26 * dpr;
        const availW = w - padL - padR;
        const availH = h - padT - padB;
        const slotW = availW / count;
        const barW = Math.max(4 * dpr, slotW * 0.68);

        if (isClassic) {
          const marks = [
            { yFrac: 0, text: '+3' },
            { yFrac: 0.22, text: '0dB' },
            { yFrac: 0.5, text: '-12' },
            { yFrac: 0.82, text: '-24' },
          ];
          ctx.font = `600 ${Math.round(8.5 * dpr)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'right';
          for (const mk of marks) {
            const gy = padT + mk.yFrac * availH;
            ctx.strokeStyle = mk.text === '0dB' ? 'rgba(239,68,68,0.28)' : 'rgba(255,255,255,0.07)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padL, gy);
            ctx.lineTo(padL + availW, gy);
            ctx.stroke();
            ctx.fillStyle = mk.text === '+3' || mk.text === '0dB' ? '#f87171' : '#64748b';
            ctx.fillText(mk.text, padL - 6 * dpr, gy + 3 * dpr);
          }
        }

        for (let i = 0; i < count; i++) {
          const x = padL + i * slotW + (slotW - barW) / 2;
          const val = bands[i];
          const barH = Math.max(2.5 * dpr, val * availH);
          const y = padT + availH - barH;

          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(x, padT, barW, availH);

          if (isClassic) {
            const cGrad = ctx.createLinearGradient(0, padT + availH, 0, padT);
            cGrad.addColorStop(0, '#10b981');
            cGrad.addColorStop(0.65, '#84cc16');
            cGrad.addColorStop(0.82, '#facc15');
            cGrad.addColorStop(1, '#ef4444');
            ctx.fillStyle = cGrad;
          } else {
            const col = resolveBarColor(theme, i, count, val, tSec, custom);
            const grad = ctx.createLinearGradient(0, padT + availH, 0, y);
            grad.addColorStop(0, 'rgba(15,23,42,0.4)');
            grad.addColorStop(0.25, col);
            grad.addColorStop(1, col);
            ctx.fillStyle = grad;
          }
          ctx.fillRect(x, y, barW, barH);

          const py = padT + availH - peak64.peaks[i] * availH;
          ctx.fillStyle = isClassic && peak64.peaks[i] > 0.78 ? '#ef4444' : '#ffffff';
          ctx.fillRect(x, py - 2 * dpr, barW, 2 * dpr);
        }
      } else if (curMode === 'mirror-animated') {
        const count = 32;
        const bands = getSampledBands(count, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.36, 0.85);

        const padX = 20 * dpr;
        const padY = 20 * dpr;
        const availW = w - padX * 2;
        const halfH = (h - padY * 2) * 0.46;
        const midY = h / 2;
        const slotW = availW / count;
        const barW = Math.max(3 * dpr, slotW * 0.6);

        // Animated shimmer horizon wave
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const hx = padX + i * slotW;
          const hy = midY + Math.sin(tSec * 4.2 + i * 0.45) * 2.5 * dpr;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.2 * dpr;
        ctx.stroke();

        for (let i = 0; i < count; i++) {
          const x = padX + i * slotW + (slotW - barW) / 2;
          const shimmer = 0.03 * Math.sin(tSec * 5 + i * 0.5);
          const val = Math.min(1, Math.max(0.02, bands[i] + shimmer));
          const span = val * halfH;
          const col = resolveBarColor(theme, i, count, val, tSec, custom);

          const grad = ctx.createLinearGradient(0, midY - span, 0, midY + span);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.18, col);
          grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
          grad.addColorStop(0.82, col);
          grad.addColorStop(1, '#ffffff');

          ctx.fillStyle = col;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.roundRect(x, midY - span, barW, span * 2, 2 * dpr);
          ctx.fill();
          ctx.globalAlpha = 1;

          // Mirrored top and bottom peak caps
          const peakSpan = peak64.peaks[i] * halfH;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, midY - peakSpan - 2 * dpr, barW, 1.8 * dpr);
          ctx.fillRect(x, midY + peakSpan, barW, 1.8 * dpr);
        }
      } else if (curMode === 'sun') {
        const bands = getSampledBands(36, frame.freqData, frame.sampleRate, playing, tSec);
        const bass = (bands[0] + bands[1] + bands[2]) / 3;
        const mid = (bands[10] + bands[11] + bands[12]) / 3;
        const cx = w / 2;
        const cy = h / 2;
        const coreR = Math.min(w, h) * (0.16 + bass * 0.06);

        // Solar atmospheric glow
        const aura = ctx.createRadialGradient(cx, cy, coreR * 0.2, cx, cy, coreR * 3.1);
        const coreCol = theme === 'rainbow' || theme === 'rainbow-dynamic' ? '#fbbf24' : resolveBarColor(theme, 2, 10, 0.9, tSec, custom);
        aura.addColorStop(0, '#ffffff');
        aura.addColorStop(0.32, coreCol);
        aura.addColorStop(0.7, 'rgba(249, 115, 22, 0.18)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 3.1, 0, Math.PI * 2);
        ctx.fill();

        // Rotating solar corona rays synced to 36 bands
        const rot = tSec * (playing ? 0.35 : 0.1);
        for (let i = 0; i < 36; i++) {
          const ang = rot + (i / 36) * Math.PI * 2;
          const val = bands[i];
          const rayLen = coreR * 0.45 + val * Math.min(w, h) * 0.24;
          const r1 = coreR + 4 * dpr;
          const r2 = r1 + rayLen;
          const spread = 0.045;

          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang - spread) * r1, cy + Math.sin(ang - spread) * r1);
          ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
          ctx.lineTo(cx + Math.cos(ang + spread) * r1, cy + Math.sin(ang + spread) * r1);
          ctx.closePath();
          ctx.fillStyle = resolveBarColor(theme, i, 36, val, tSec, custom);
          ctx.globalAlpha = 0.72 + val * 0.28;
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Pulsing sun disc
        const discGrad = ctx.createRadialGradient(cx - coreR * 0.2, cy - coreR * 0.2, 2, cx, cy, coreR);
        discGrad.addColorStop(0, '#fffbeb');
        discGrad.addColorStop(0.6, coreCol);
        discGrad.addColorStop(1, resolveBarColor(theme, 7, 10, mid, tSec, custom));
        ctx.beginPath();
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
        ctx.fillStyle = discGrad;
        ctx.fill();
      } else if (curMode === 'star' || curMode === 'leds-star') {
        const isLedsStar = curMode === 'leds-star';
        const bands = getSampledBands(20, frame.freqData, frame.sampleRate, playing, tSec);
        const bass = (bands[0] + bands[1] + bands[2]) / 3;
        const cx = w / 2;
        const cy = h / 2;
        const maxR = Math.min(w, h) * 0.4;
        const points = 5;
        const rot = tSec * (playing ? 0.32 : 0.12) - Math.PI / 2;

        if (isLedsStar) {
          // 10 radial star spokes (5 main tips + 5 valleys) rendered as discrete glowing LEDs
          const spokes = 10;
          const ledsPerSpoke = 10;
          for (let s = 0; s < spokes; s++) {
            const ang = rot + (s / spokes) * Math.PI * 2;
            const isTip = s % 2 === 0;
            const bandVal = bands[s * 2];
            const litCount = Math.max(1, Math.round(bandVal * ledsPerSpoke));
            const spokeReach = (isTip ? maxR : maxR * 0.56) * (0.85 + bass * 0.18);

            for (let l = 0; l < ledsPerSpoke; l++) {
              const frac = (l + 1) / ledsPerSpoke;
              const dist = 12 * dpr + frac * spokeReach;
              const lx = cx + Math.cos(ang) * dist;
              const ly = cy + Math.sin(ang) * dist;
              const ledR = (isTip ? 3.8 : 3.0) * dpr * (0.75 + frac * 0.4);

              ctx.beginPath();
              ctx.arc(lx, ly, ledR, 0, Math.PI * 2);
              if (l < litCount) {
                ctx.fillStyle = resolveBarColor(theme, s * 2, 20, frac, tSec, custom);
                ctx.globalAlpha = 0.95;
              } else {
                ctx.fillStyle = 'rgba(255,255,255,0.09)';
                ctx.globalAlpha = 1;
              }
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, 7 * dpr * (1 + bass * 0.3), 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        } else {
          // Multi-layer pulsing VU Star + radial beams
          for (let i = 0; i < 20; i++) {
            const ang = rot + (i / 20) * Math.PI * 2;
            const len = maxR * 0.55 + bands[i] * maxR * 0.5;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
            ctx.strokeStyle = resolveBarColor(theme, i, 20, bands[i], tSec, custom);
            ctx.globalAlpha = 0.35;
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          const drawStar = (outerR: number, innerR: number, angleOffset: number) => {
            ctx.beginPath();
            for (let i = 0; i < points * 2; i++) {
              const r = i % 2 === 0 ? outerR : innerR;
              const ang = angleOffset + (i * Math.PI) / points;
              const px = cx + Math.cos(ang) * r;
              const py = cy + Math.sin(ang) * r;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          };

          const outer = maxR * (0.68 + bass * 0.28);
          const inner = outer * 0.44;
          drawStar(outer * 1.15, inner * 1.15, rot);
          ctx.strokeStyle = resolveBarColor(theme, 4, 10, bass, tSec, custom);
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
          ctx.globalAlpha = 1;

          drawStar(outer, inner, rot);
          const starGrad = ctx.createRadialGradient(cx, cy, 4 * dpr, cx, cy, outer);
          starGrad.addColorStop(0, '#ffffff');
          starGrad.addColorStop(0.45, resolveBarColor(theme, 2, 10, 0.9, tSec, custom));
          starGrad.addColorStop(1, resolveBarColor(theme, 8, 10, 0.9, tSec, custom));
          ctx.fillStyle = starGrad;
          ctx.globalAlpha = 0.42 + bass * 0.35;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4 * dpr;
          ctx.stroke();
        }
      } else if (curMode === 'matrix') {
        const cols = 28;
        const rows = 14;
        const bands = getSampledBands(cols, frame.freqData, frame.sampleRate, playing, tSec);
        peak64 = stepPeakHold(bands, peak64, dt, 0.32, 0.85);

        const padX = 20 * dpr;
        const padY = 20 * dpr;
        const availW = w - padX * 2;
        const availH = h - padY * 2;
        const cellGap = 3.5 * dpr;
        const cellW = (availW - cellGap * (cols - 1)) / cols;
        const cellH = (availH - cellGap * (rows - 1)) / rows;
        const dotSize = Math.min(cellW, cellH);
        const gridW = cols * dotSize + (cols - 1) * cellGap;
        const gridH = rows * dotSize + (rows - 1) * cellGap;
        const startX = (w - gridW) / 2;
        const startY = (h - gridH) / 2;

        for (let c = 0; c < cols; c++) {
          const exactLit = bands[c] * rows;
          const fullLit = Math.floor(exactLit);
          const frac = exactLit - fullLit;
          const peakR = Math.min(rows - 1, Math.floor(peak64.peaks[c] * rows));
          const rainHead = Math.floor((tSec * (4 + (c % 5)) + c * 2.7) % (rows + 5));

          for (let r = 0; r < rows; r++) {
            const x = startX + c * (dotSize + cellGap);
            const y = startY + gridH - (r + 1) * dotSize - r * cellGap;
            const ratio = (r + 1) / rows;
            const col = resolveBarColor(theme, c, cols, ratio, tSec, custom);
            const rowFromTop = rows - 1 - r;
            const rainDist = rainHead - rowFromTop;

            if (r < fullLit || r === peakR) {
              ctx.fillStyle = r === peakR && r >= fullLit ? '#ffffff' : col;
              ctx.globalAlpha = 0.94;
            } else if (r === fullLit && frac > 0.1) {
              ctx.fillStyle = col;
              ctx.globalAlpha = 0.2 + frac * 0.72;
            } else if (rainDist >= 0 && rainDist <= 2) {
              ctx.fillStyle = col;
              ctx.globalAlpha = 0.18 - rainDist * 0.05;
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.05)';
              ctx.globalAlpha = 1;
            }
            ctx.beginPath();
            ctx.roundRect(x, y, dotSize, dotSize, 2.5 * dpr);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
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
    <canvas
      ref={canvasRef}
      data-testid="vu-stage-canvas"
      data-vu-mode={mode}
      className="h-full w-full block rounded-xl bg-[#04060b]"
    />
  );
};
