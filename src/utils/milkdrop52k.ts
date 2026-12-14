import type { MilkPresetItem } from '../types/audio';

export const REALTIME_52K_TOTAL = 52000;

const ADJECTIVES = [
  'Hyper', 'Neon', 'Quantum', 'Solar', 'Astral', 'Prism', 'Vortex', 'Crystal',
  'Velvet', 'Pulse', 'Kinetic', 'Obsidian', 'Radiant', 'Echo', 'Nova', 'Chromic',
  'Fractal', 'Luminous', 'Aurora', 'Magnetic',
];

const NOUNS = [
  'Spiral', 'Nebula', 'Tunnel', 'Horizon', 'Matrix', 'Wave', 'Cascade', 'Mirage',
  'Drift', 'Reactor', 'Orbit', 'Bloom', 'Lattice', 'Warp', 'Flux', 'Beacon',
  'Kaleidoscope', 'Spectrum', 'Driftfield', 'Vortex',
];

/**
 *Deterministic fast PRNG (Mulberry32) so preset #0..#51999 are 100% reproducible.
 */
export function seededRandom(seed: number): () => number {
  let a = (seed + 0x6d2b79f5) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getRealtime52kPresetName(index: number): string {
  const safeIdx = Math.max(0, Math.min(REALTIME_52K_TOTAL - 1, Math.floor(index)));
  const adj = ADJECTIVES[safeIdx % ADJECTIVES.length];
  const noun = NOUNS[Math.floor(safeIdx / ADJECTIVES.length) % NOUNS.length];
  const variant = Math.floor(safeIdx / (ADJECTIVES.length * NOUNS.length)) + 1;
  const padded = String(safeIdx + 1).padStart(5, '0');
  return `#${padded} ${adj} ${noun} v${variant}`;
}

/**
 * Generates any MilkDrop2 preset from the 52,000-entry collection in < 1ms
 * by deterministically recombining base presets (motion/equations, warp/comp shaders,
 * waves/shapes, and calibrated baseVals) without storing 52k objects in RAM.
 */
export function synthesizeRealtimePreset(
  index: number,
  basePresets: MilkPresetItem[]
): Record<string, unknown> {
  if (basePresets.length === 0) {
    return {
      baseVals: { rating: 4, decay: 0.98, gammaadj: 2, wave_mode: 0, zoom: 1.02 },
      shapes: [],
      waves: [],
      init_eqs_str: '',
      frame_eqs_str: 'wave_r = 0.5 + 0.5*sin(time); wave_g = 0.5 + 0.5*cos(time);',
      pixel_eqs_str: '',
      warp: '',
      comp: '',
    };
  }

  const safeIdx = Math.max(0, Math.min(REALTIME_52K_TOTAL - 1, Math.floor(index)));
  const rand = seededRandom(safeIdx * 7919 + 17);
  const count = basePresets.length;

  const motionSrc = basePresets[safeIdx % count]?.presetData ?? {};
  const shaderSrc = basePresets[(safeIdx * 7 + Math.floor(safeIdx / count) * 13) % count]?.presetData ?? motionSrc;
  const waveSrc = basePresets[(safeIdx * 19 + 5) % count]?.presetData ?? motionSrc;

  const baseValsSource = (motionSrc.baseVals as Record<string, number> | undefined) ?? {};
  const mergedBaseVals: Record<string, number> = {
    ...baseValsSource,
    decay: Math.min(0.995, Math.max(0.9, (baseValsSource.decay ?? 0.98) + (rand() - 0.5) * 0.03)),
    gammaadj: Math.min(2.8, Math.max(1.2, (baseValsSource.gammaadj ?? 2.0) + (rand() - 0.5) * 0.4)),
    zoom: Math.min(1.08, Math.max(0.94, (baseValsSource.zoom ?? 1.01) + (rand() - 0.5) * 0.03)),
    rot: Math.max(-0.08, Math.min(0.08, (baseValsSource.rot ?? 0) + (rand() - 0.5) * 0.03)),
    wave_r: Math.min(1, Math.max(0, rand())),
    wave_g: Math.min(1, Math.max(0, rand())),
    wave_b: Math.min(1, Math.max(0, rand())),
    mv_r: Math.min(1, Math.max(0, rand())),
    mv_g: Math.min(1, Math.max(0, rand())),
    mv_b: Math.min(1, Math.max(0, rand())),
  };

  return {
    baseVals: mergedBaseVals,
    shapes: Array.isArray(waveSrc.shapes) ? waveSrc.shapes : motionSrc.shapes ?? [],
    waves: Array.isArray(waveSrc.waves) ? waveSrc.waves : motionSrc.waves ?? [],
    init_eqs_str: typeof motionSrc.init_eqs_str === 'string' ? motionSrc.init_eqs_str : '',
    frame_eqs_str: typeof motionSrc.frame_eqs_str === 'string' ? motionSrc.frame_eqs_str : '',
    pixel_eqs_str: typeof motionSrc.pixel_eqs_str === 'string' ? motionSrc.pixel_eqs_str : '',
    warp: typeof shaderSrc.warp === 'string' ? shaderSrc.warp : '',
    comp: typeof shaderSrc.comp === 'string' ? shaderSrc.comp : '',
  };
}

/**
 * Exports a Butterchurn/MilkDrop preset back to standard .milk text format
 * so users can save/share presets created in real time.
 */
export function exportPresetToMilkText(name: string, preset: Record<string, unknown>): string {
  const baseVals = (preset.baseVals as Record<string, unknown> | undefined) ?? {};
  const lines: string[] = [
    'MILKDROP_PRESET_VERSION=201',
    'PSVERSION=2',
    'PSVERSION_WARP=2',
    'PSVERSION_COMP=2',
    `// Exported by VFD Studio: ${name}`,
    '[preset00]',
  ];

  for (const [k, v] of Object.entries(baseVals)) {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') {
      lines.push(`${k}=${v}`);
    }
  }

  const pushEqBlock = (prefix: string, code: unknown) => {
    if (typeof code !== 'string' || !code.trim()) return;
    const rawLines = code.split(/\r?\n/).filter((l) => l.trim().length > 0);
    rawLines.forEach((line, idx) => {
      lines.push(`${prefix}${idx + 1}=${line}`);
    });
  };

  pushEqBlock('per_frame_init_', preset.init_eqs_str);
  pushEqBlock('per_frame_', preset.frame_eqs_str);
  pushEqBlock('per_pixel_', preset.pixel_eqs_str);
  pushEqBlock('warp_', preset.warp);
  pushEqBlock('comp_', preset.comp);

  return lines.join('\n') + '\n';
}
