import type {
  ColorThemeId,
  ColorThemeMeta,
  EqPreset,
  LcdBgThemeMeta,
  VuModeId,
  VuModeMeta,
} from '../types/audio';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'] as const;

export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass-boost', name: 'Super Graves', gains: [8, 7, 5, 2, 0, 0, 1, 2, 3, 2] },
  { id: 'rock', name: 'Rock', gains: [5, 4, 2, 0, -1, 0, 2, 4, 5, 4] },
  { id: 'electronic', name: 'Eletrônica', gains: [6, 5, 2, 0, -2, 1, 2, 4, 6, 5] },
  { id: 'vocal', name: 'Voz Clara', gains: [-2, -1, 0, 2, 4, 5, 4, 2, 0, -1] },
  { id: 'jazz', name: 'Jazz', gains: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4] },
  { id: 'v-shape', name: 'V-Shape', gains: [7, 5, 2, -2, -4, -3, 1, 4, 6, 7] },
  { id: 'classical', name: 'Clássica', gains: [4, 3, 2, 0, -1, 0, 1, 3, 4, 4] },
];

export const VU_MODES: VuModeMeta[] = [
  { id: 'bars-15-thin', label: '15 Barras VU Dinâmica Finos', shortLabel: '15 Barras Finas', category: 'vu' },
  { id: 'bars-30-thin', label: 'VU Dinâmico 30 Barras Finos', shortLabel: '30 Barras Finas', category: 'vu' },
  { id: 'bars-17-spark', label: 'VU 17 Barras Faísca', shortLabel: '17 Faísca', category: 'vu' },
  { id: 'bars-20', label: 'VU 20 Barras', shortLabel: '20 Barras', category: 'vu' },
  { id: 'bars-20-classic', label: 'VU 20 Barras Clássico', shortLabel: '20 Clássico', category: 'vu' },
  { id: 'leds-thin', label: 'VU LEDs Finos', shortLabel: 'LEDs Finos', category: 'vu' },
  { id: 'leds-30-dynamic', label: 'VU 30 Barras LEDs Dinâmico', shortLabel: '30 LEDs Din.', category: 'vu' },
  { id: 'leds', label: 'VU LEDs', shortLabel: 'VU LEDs', category: 'vu' },
  { id: 'leds-separated', label: 'VU LEDs Separados', shortLabel: 'LEDs Sep.', category: 'vu' },
  { id: 'leds-star', label: 'VU LEDs Estrela', shortLabel: 'LEDs Estrela', category: 'scene' },
  { id: 'spectrum', label: 'VU Spectrum', shortLabel: 'Spectrum', category: 'vu' },
  { id: 'spectrum-rainbow', label: 'VU Spectrum Arco-Íris', shortLabel: 'Arco-Íris', category: 'vu' },
  { id: 'classic', label: 'VU Classic (Agulha Estéreo)', shortLabel: 'Classic', category: 'vu' },
  { id: 'square-thin', label: 'VU Dinâmico Quadrado Finos', shortLabel: 'Quad. Finos', category: 'vu' },
  { id: 'square', label: 'VU Quadrado', shortLabel: 'Quadrado', category: 'vu' },
  { id: 'mirror-animated', label: 'VU Espelho Animado', shortLabel: 'Espelho', category: 'vu' },
  { id: 'album-cover', label: 'VU Capa da Música', shortLabel: 'Capa', category: 'scene' },
  { id: 'analysis', label: 'VU Análise Espectral', shortLabel: 'Análise', category: 'vu' },
  { id: 'band-dancer', label: 'VU Banda & Pessoa Dançando', shortLabel: 'Banda/Dança', category: 'scene' },
  { id: 'wave', label: 'VU Onda (Osciloscópio)', shortLabel: 'Onda', category: 'vu' },
  { id: '3d-thin-edges', label: 'VU 3D Bordas Finas', shortLabel: '3D Finas', category: '3d' },
  { id: '3d-solid', label: 'VU 3D Sólido', shortLabel: 'VU 3D', category: '3d' },
  { id: 'meter-7', label: 'VU 7 Meter Estúdio', shortLabel: '7 Meter', category: 'vu' },
  { id: 'heart', label: 'VU Coração', shortLabel: 'Coração', category: 'scene' },
  { id: 'sun', label: 'VU Sol', shortLabel: 'VU Sol', category: 'scene' },
  { id: 'star', label: 'VU Estrela', shortLabel: 'Estrela', category: 'scene' },
  { id: 'clocks', label: 'VU Relógios', shortLabel: 'Relógios', category: 'scene' },
  { id: 'matrix', label: 'VU Matriz', shortLabel: 'Matriz', category: 'vu' },
  { id: 'milkdrop2', label: 'MilkDrop2 Real (Butterchurn WebGL)', shortLabel: 'MilkDrop2', category: 'milkdrop' },
  { id: 'milkdrop-leds-thin', label: 'MilkDrop VU LEDs Finos', shortLabel: 'MD LEDs', category: 'milkdrop' },
  { id: 'milkdrop-dynamic', label: 'MilkDrop VU Dinâmico', shortLabel: 'MD Dinâmico', category: 'milkdrop' },
  { id: 'milkdrop-bars-no-preset', label: 'MilkDrop Barras VU (Sem Preset)', shortLabel: 'MD Sem Preset', category: 'milkdrop' },
  { id: 'milkdrop-visualizer-vu', label: 'MilkDrop Visualizer VU', shortLabel: 'MD Visualizer', category: 'milkdrop' },
];

export type MilkDropOverlayType =
  | 'none'
  | 'leds-thin'
  | 'dynamic'
  | 'bars-no-preset'
  | 'visualizer-vu';

export type MilkDropVuModeId =
  | 'milkdrop2'
  | 'milkdrop-leds-thin'
  | 'milkdrop-dynamic'
  | 'milkdrop-bars-no-preset'
  | 'milkdrop-visualizer-vu';

export function isMilkDropMode(mode: VuModeId): mode is MilkDropVuModeId {
  return (
    mode === 'milkdrop2' ||
    mode === 'milkdrop-leds-thin' ||
    mode === 'milkdrop-dynamic' ||
    mode === 'milkdrop-bars-no-preset' ||
    mode === 'milkdrop-visualizer-vu'
  );
}

export function getMilkDropOverlayType(mode: VuModeId): MilkDropOverlayType {
  if (mode === 'milkdrop-leds-thin') return 'leds-thin';
  if (mode === 'milkdrop-dynamic') return 'dynamic';
  if (mode === 'milkdrop-bars-no-preset') return 'bars-no-preset';
  if (mode === 'milkdrop-visualizer-vu') return 'visualizer-vu';
  return 'none';
}

export function isMilkDropPresetSelectable(mode: VuModeId): boolean {
  return isMilkDropMode(mode) && mode !== 'milkdrop-bars-no-preset';
}

export const COLOR_THEMES: ColorThemeMeta[] = [
  { id: 'rainbow', label: 'Arco-Íris Completo', primary: '#00e5ff', secondary: '#ec4899', isRainbow: true },
  { id: 'rainbow-dynamic', label: 'Arco-Íris Dinâmico', primary: '#22d3ee', secondary: '#f59e0b', isRainbow: true },
  { id: 'vfd-cyan', label: 'VFD Ciano AMOLED', primary: '#00f0ff', secondary: '#10b981', isRainbow: false },
  { id: 'amber-studio', label: 'Âmbar Estúdio', primary: '#f59e0b', secondary: '#ef4444', isRainbow: false },
  { id: 'ruby-neon', label: 'Rubi & Coral', primary: '#fb7185', secondary: '#f43f5e', isRainbow: false },
  { id: 'emerald', label: 'Esmeralda Clássica', primary: '#10b981', secondary: '#84cc16', isRainbow: false },
  { id: 'violet-plasma', label: 'Violeta Plasma', primary: '#a855f7', secondary: '#ec4899', isRainbow: false },
  { id: 'cobalt-laser', label: 'Azul Cobalto', primary: '#3b82f6', secondary: '#38bdf8', isRainbow: false },
  { id: 'magenta-synth', label: 'Magenta Synth', primary: '#e879f9', secondary: '#f43f5e', isRainbow: false },
  { id: 'ice-silver', label: 'Prata Gelo', primary: '#e2e8f0', secondary: '#94a3b8', isRainbow: false },
  { id: 'custom', label: 'Cor Personalizada', primary: '#38bdf8', secondary: '#a855f7', isRainbow: false },
];

export const LCD_BG_THEMES: LcdBgThemeMeta[] = [
  { id: 'amoled', label: 'Preto AMOLED', bgHex: '#03090d' },
  { id: 'navy', label: 'Azul Noturno', bgHex: '#061529' },
  { id: 'emerald-lcd', label: 'Verde VFD', bgHex: '#041c17' },
  { id: 'amber-lcd', label: 'Âmbar Retrô', bgHex: '#1f1205' },
  { id: 'violet-lcd', label: 'Violeta Estúdio', bgHex: '#170926' },
  { id: 'ruby-lcd', label: 'Rubi Escuro', bgHex: '#230812' },
  { id: 'slate-lcd', label: 'Grafite Fosco', bgHex: '#121822' },
  { id: 'match-theme', label: 'Cor dos Botões', bgHex: '#0a1622' },
  { id: 'custom', label: 'Cor Personalizada', bgHex: '#0c1e2e' },
];

export function clampGainDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, Math.round(db * 10) / 10));
}

export function formatFrequencyLabel(hz: number): string {
  if (hz >= 1000) {
    const k = hz / 1000;
    return Number.isInteger(k) ? `${k}kHz` : `${k.toFixed(1)}kHz`;
  }
  return `${hz}Hz`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRemainingDuration(currentTime: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '-0:00';
  const rem = Math.max(0, duration - (Number.isFinite(currentTime) ? currentTime : 0));
  return `-${formatDuration(rem)}`;
}

export function formatLcdClockAndDate(now: Date): {
  timeStr: string;
  dateStr: string;
  weekdayStr: string;
} {
  const pad = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const dateStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const weekdayStr = weekdays[now.getDay()] ?? 'Seg';
  return { timeStr, dateStr, weekdayStr };
}

export function formatAudioCodecLabel(mimeType?: string): string {
  if (!mimeType) return 'PCM';
  const lower = mimeType.toLowerCase();
  if (lower.includes('wav')) return 'WAV';
  if (lower.includes('flac')) return 'FLAC';
  if (lower.includes('ogg')) return 'OGG';
  if (lower.includes('aac') || lower.includes('mp4') || lower.includes('m4a')) return 'AAC';
  if (lower.includes('opus')) return 'OPUS';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'MP3';
  return 'AUDIO';
}

/**
 * Maps an FFT byte frequency array (0..255) into N logarithmically spaced bands (28Hz .. 16kHz).
 */
export function computeLogBands(
  freqData: Uint8Array,
  bandCount: number,
  sampleRate = 44100,
  fftSize = 2048
): number[] {
  const result = new Array<number>(bandCount).fill(0);
  if (!freqData.length || bandCount <= 0) return result;

  const nyquist = sampleRate / 2;
  const binCount = freqData.length;
  const minFreq = 28;
  const maxFreq = Math.min(16500, nyquist * 0.92);
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);

  for (let b = 0; b < bandCount; b++) {
    const t0 = b / bandCount;
    const t1 = (b + 1) / bandCount;
    const f0 = Math.pow(10, logMin + (logMax - logMin) * t0);
    const f1 = Math.pow(10, logMin + (logMax - logMin) * t1);

    const startBin = Math.max(0, Math.floor((f0 / nyquist) * binCount));
    const endBin = Math.min(binCount - 1, Math.max(startBin, Math.ceil((f1 / nyquist) * binCount)));

    let sum = 0;
    let peak = 0;
    let count = 0;
    for (let i = startBin; i <= endBin; i++) {
      const v = freqData[i] / 255;
      sum += v;
      if (v > peak) peak = v;
      count++;
    }
    const avg = count > 0 ? sum / count : 0;
    // Blend average and peak so narrow bass kicks and high hats both stay punchy
    const energy = avg * 0.55 + peak * 0.45;
    // Subtle high-frequency presence boost for balanced visual response
    const tilt = 1 + (b / Math.max(1, bandCount - 1)) * 0.18;
    result[b] = Math.min(1, energy * tilt);
  }
  return result;
}

export interface PeakHoldState {
  peaks: number[];
  holdTimers: number[];
}

export function stepPeakHold(
  levels: number[],
  prevState: PeakHoldState,
  dtSeconds: number,
  holdDuration = 0.38,
  fallSpeed = 0.85
): PeakHoldState {
  const len = levels.length;
  const peaks = new Array<number>(len);
  const holdTimers = new Array<number>(len);

  for (let i = 0; i < len; i++) {
    const cur = levels[i] ?? 0;
    const prevPeak = prevState.peaks[i] ?? 0;
    const prevTimer = prevState.holdTimers[i] ?? 0;

    if (cur >= prevPeak) {
      peaks[i] = cur;
      holdTimers[i] = holdDuration;
    } else if (prevTimer > dtSeconds) {
      peaks[i] = prevPeak;
      holdTimers[i] = prevTimer - dtSeconds;
    } else {
      const decayDt = dtSeconds - prevTimer;
      peaks[i] = Math.max(cur, prevPeak - fallSpeed * decayDt);
      holdTimers[i] = 0;
    }
  }

  return { peaks, holdTimers };
}

/**
 * Frame-rate-independent exponential smoothing for ultra-fluid VU bars across 60Hz/120Hz+ displays.
 */
export function smoothBandLevels(
  targets: number[],
  prevSmoothed: number[],
  dtSeconds: number,
  attackRate = 30,
  releaseRate = 9.5
): number[] {
  const len = targets.length;
  const out = new Array<number>(len);
  const dt = Math.max(0.001, Math.min(0.05, dtSeconds));
  const attackAlpha = 1 - Math.exp(-attackRate * dt);
  const releaseAlpha = 1 - Math.exp(-releaseRate * dt);

  for (let i = 0; i < len; i++) {
    const prev = prevSmoothed[i] ?? 0;
    const target = targets[i] ?? 0;
    const alpha = target >= prev ? attackAlpha : releaseAlpha;
    out[i] = prev + (target - prev) * alpha;
  }
  return out;
}

/**
 * Resolves a bar color (CSS hsl/hex) for any band index according to the active ColorThemeId.
 */
export function resolveBarColor(
  themeId: ColorThemeId,
  bandIndex: number,
  totalBands: number,
  level: number,
  phaseOffset = 0,
  customHex = '#38bdf8'
): string {
  const ratio = totalBands > 1 ? bandIndex / (totalBands - 1) : 0;
  if (themeId === 'rainbow') {
    const hue = Math.round(ratio * 300);
    return `hsl(${hue}, 94%, ${52 + level * 10}%)`;
  }
  if (themeId === 'rainbow-dynamic') {
    const hue = Math.round((ratio * 300 + phaseOffset * 60) % 360);
    return `hsl(${hue}, 96%, ${54 + level * 10}%)`;
  }
  if (themeId === 'vfd-cyan') {
    if (level > 0.86) return '#ff4d6d';
    if (level > 0.68) return '#fbbf24';
    return `hsl(${174 + ratio * 18}, 95%, ${48 + level * 14}%)`;
  }
  if (themeId === 'amber-studio') {
    if (level > 0.88) return '#ef4444';
    return `hsl(${32 + ratio * 16}, 95%, ${50 + level * 12}%)`;
  }
  if (themeId === 'ruby-neon') {
    return `hsl(${342 + ratio * 24}, 92%, ${54 + level * 10}%)`;
  }
  if (themeId === 'emerald') {
    if (level > 0.86) return '#ef4444';
    if (level > 0.68) return '#facc15';
    return `hsl(${136 + ratio * 20}, 86%, ${46 + level * 12}%)`;
  }
  if (themeId === 'violet-plasma') {
    if (level > 0.88) return '#f472b6';
    return `hsl(${268 + ratio * 26}, 90%, ${56 + level * 12}%)`;
  }
  if (themeId === 'cobalt-laser') {
    if (level > 0.88) return '#38bdf8';
    return `hsl(${210 + ratio * 20}, 92%, ${54 + level * 12}%)`;
  }
  if (themeId === 'magenta-synth') {
    if (level > 0.88) return '#fb7185';
    return `hsl(${294 + ratio * 34}, 92%, ${58 + level * 10}%)`;
  }
  if (themeId === 'ice-silver') {
    if (level > 0.88) return '#38bdf8';
    return `hsl(${210 + ratio * 12}, 26%, ${66 + level * 18}%)`;
  }
  return customHex;
}

export interface VuBorderLevels {
  bands10: number[];
  overall: number;
}

export function computeVuBorderLevels(
  freqData: Uint8Array,
  rmsLeft: number,
  rmsRight: number,
  sampleRate: number,
  isPlaying: boolean,
  prevBands: number[],
  dtSeconds: number,
  timeSec: number
): VuBorderLevels {
  const raw = computeLogBands(freqData, 10, sampleRate, 2048);
  const stereoEnergy = Math.min(1, Math.max(0, (rmsLeft + rmsRight) * 0.55));
  const targets = new Array<number>(10);

  for (let i = 0; i < 10; i++) {
    if (isPlaying) {
      targets[i] = Math.min(1, Math.max(0.14, raw[i] * 0.85 + stereoEnergy * 0.35));
    } else {
      targets[i] = 0.2 + 0.08 * Math.sin(timeSec * 1.9 + i * 0.62);
    }
  }

  const bands10 = smoothBandLevels(targets, prevBands, dtSeconds, 32, 9.5);
  let sum = 0;
  for (let i = 0; i < bands10.length; i++) {
    sum += bands10[i];
  }
  const avg = sum / Math.max(1, bands10.length);
  const overall = Math.min(1, Math.max(0, isPlaying ? Math.max(avg, stereoEnergy) : avg));

  return { bands10, overall };
}
