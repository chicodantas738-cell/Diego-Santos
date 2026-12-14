export type VuModeId =
  | 'bars-15-thin'
  | 'bars-30-thin'
  | 'bars-17-spark'
  | 'bars-20'
  | 'bars-20-classic'
  | 'leds-thin'
  | 'leds-30-dynamic'
  | 'leds'
  | 'leds-separated'
  | 'leds-star'
  | 'spectrum'
  | 'spectrum-rainbow'
  | 'classic'
  | 'square-thin'
  | 'square'
  | 'mirror-animated'
  | 'album-cover'
  | 'analysis'
  | 'band-dancer'
  | 'wave'
  | '3d-thin-edges'
  | '3d-solid'
  | 'meter-7'
  | 'heart'
  | 'sun'
  | 'star'
  | 'clocks'
  | 'matrix'
  | 'milkdrop2'
  | 'milkdrop-leds-thin'
  | 'milkdrop-dynamic'
  | 'milkdrop-bars-no-preset'
  | 'milkdrop-visualizer-vu';

export interface VuModeMeta {
  id: VuModeId;
  label: string;
  shortLabel: string;
  category: 'vu' | '3d' | 'scene' | 'milkdrop';
}

export type ColorThemeId =
  | 'rainbow'
  | 'rainbow-dynamic'
  | 'vfd-cyan'
  | 'amber-studio'
  | 'ruby-neon'
  | 'emerald'
  | 'violet-plasma'
  | 'cobalt-laser'
  | 'magenta-synth'
  | 'ice-silver'
  | 'custom';

export interface ColorThemeMeta {
  id: ColorThemeId;
  label: string;
  primary: string;
  secondary: string;
  isRainbow: boolean;
}

export type LcdBgModeId =
  | 'amoled'
  | 'navy'
  | 'emerald-lcd'
  | 'amber-lcd'
  | 'violet-lcd'
  | 'ruby-lcd'
  | 'slate-lcd'
  | 'match-theme'
  | 'custom';

export interface LcdBgThemeMeta {
  id: LcdBgModeId;
  label: string;
  bgHex: string;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: number[]; // length 10, dB in [-12, 12]
}

export type TrackSourceType = 'builtin' | 'indexeddb' | 'fs-handle';

export interface TrackItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  year?: string;
  duration: number;
  folderName: string;
  sourceType: TrackSourceType;
  coverUrl?: string;
  audioUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: number;
}

export type MilkPresetPack = 'base' | 'extra' | 'extra2' | 'md1' | 'imported' | 'realtime-52k';

export interface MilkPresetItem {
  id: string;
  name: string;
  pack: MilkPresetPack;
  presetData?: Record<string, unknown>;
  rawMilk?: string;
  seedIndex?: number;
  createdAt?: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type StudioRackTab = 'library' | 'equalizer' | 'milkdrop';
