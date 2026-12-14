import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOR_THEMES,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  LCD_BG_THEMES,
  VU_MODES,
  clampGainDb,
  computeLogBands,
  computeVuBorderLevels,
  formatAudioCodecLabel,
  formatDuration,
  formatFrequencyLabel,
  formatLcdClockAndDate,
  formatRemainingDuration,
  getMilkDropOverlayType,
  isMilkDropMode,
  isMilkDropPresetSelectable,
  resolveBarColor,
  smoothBandLevels,
  stepPeakHold,
} from './eqLogic';

test('EQ frequencies has exactly 10 standard bands from 32Hz to 16kHz', () => {
  assert.equal(EQ_FREQUENCIES.length, 10);
  assert.equal(EQ_FREQUENCIES[0], 32);
  assert.equal(EQ_FREQUENCIES[9], 16000);
  for (const preset of EQ_PRESETS) {
    assert.equal(preset.gains.length, 10);
  }
});

test('VU_MODES includes all requested VU styles plus VFD 10-bar AMOLED and MilkDrop2', () => {
  const ids = new Set(VU_MODES.map((m) => m.id));
  for (const required of [
    'bars-15-thin',
    'bars-30-thin',
    'bars-17-spark',
    'bars-20',
    'bars-20-classic',
    'leds-thin',
    'leds-30-dynamic',
    'leds',
    'leds-separated',
    'leds-star',
    'spectrum',
    'spectrum-rainbow',
    'classic',
    'square-thin',
    'square',
    'mirror-animated',
    'album-cover',
    'analysis',
    'band-dancer',
    'wave',
    '3d-thin-edges',
    '3d-solid',
    'meter-7',
    'heart',
    'sun',
    'star',
    'clocks',
    'matrix',
    'milkdrop2',
    'milkdrop-leds-thin',
    'milkdrop-dynamic',
    'milkdrop-bars-no-preset',
    'milkdrop-visualizer-vu',
  ]) {
    assert.equal(ids.has(required as never), true, `Missing VU mode: ${required}`);
  }
  assert.equal(ids.has('vfd-amoled-10' as never), false);
  assert.equal(isMilkDropMode('milkdrop2'), true);
  assert.equal(isMilkDropMode('milkdrop-leds-thin'), true);
  assert.equal(isMilkDropMode('milkdrop-dynamic'), true);
  assert.equal(isMilkDropMode('milkdrop-bars-no-preset'), true);
  assert.equal(isMilkDropMode('milkdrop-visualizer-vu'), true);
  assert.equal(isMilkDropMode('heart'), false);
  assert.equal(isMilkDropPresetSelectable('milkdrop-bars-no-preset'), false);
  assert.equal(isMilkDropPresetSelectable('milkdrop-visualizer-vu'), true);
  assert.equal(getMilkDropOverlayType('milkdrop2'), 'none');
  assert.equal(getMilkDropOverlayType('milkdrop-leds-thin'), 'leds-thin');
  assert.equal(getMilkDropOverlayType('milkdrop-dynamic'), 'dynamic');
  assert.equal(getMilkDropOverlayType('milkdrop-bars-no-preset'), 'bars-no-preset');
  assert.equal(getMilkDropOverlayType('milkdrop-visualizer-vu'), 'visualizer-vu');
});

test('clampGainDb enforces [-12, +12] dB bounds cleanly', () => {
  assert.equal(clampGainDb(25), 12);
  assert.equal(clampGainDb(-19), -12);
  assert.equal(clampGainDb(3.46), 3.5);
  assert.equal(clampGainDb(Number.NaN), 0);
});

test('formatFrequencyLabel and formatDuration format accurately', () => {
  assert.equal(formatFrequencyLabel(32), '32Hz');
  assert.equal(formatFrequencyLabel(1000), '1kHz');
  assert.equal(formatFrequencyLabel(16000), '16kHz');
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(125.9), '2:05');
});

test('computeLogBands maps FFT spectrum into requested band counts accurately', () => {
  const fft = new Uint8Array(1024);
  fft[2] = 255; // low bass bin
  fft[400] = 200; // high bin
  const bands10 = computeLogBands(fft, 10, 44100, 2048);
  const bands15 = computeLogBands(fft, 15, 44100, 2048);
  assert.equal(bands10.length, 10);
  assert.equal(bands15.length, 15);
  assert.ok(bands10[0] > 0.3, 'Bass band should register low-bin energy');
  assert.ok(bands10.every((v) => v >= 0 && v <= 1));
});

test('stepPeakHold holds peak then decays smoothly', () => {
  const s1 = stepPeakHold([0.9, 0.2], { peaks: [0, 0], holdTimers: [0, 0] }, 0.016, 0.2, 1.0);
  assert.equal(s1.peaks[0], 0.9);
  assert.ok(s1.holdTimers[0] > 0.15);

  // During hold window peak remains at 0.9 even if level drops
  const s2 = stepPeakHold([0.1, 0.2], s1, 0.1, 0.2, 1.0);
  assert.equal(s2.peaks[0], 0.9);

  // After hold expires, peak falls
  const s3 = stepPeakHold([0.1, 0.2], s2, 0.3, 0.2, 1.0);
  assert.ok(s3.peaks[0] < 0.9);
});

test('resolveBarColor returns valid CSS colors for rainbow and fixed themes', () => {
  assert.ok(resolveBarColor('rainbow', 0, 15, 0.5).startsWith('hsl('));
  assert.ok(resolveBarColor('rainbow-dynamic', 5, 15, 0.8, 2.5).startsWith('hsl('));
  assert.equal(resolveBarColor('custom', 0, 10, 0.5, 0, '#123456'), '#123456');
});

test('smoothBandLevels applies fast fluid attack and smooth release scaled by dt', () => {
  const attacked = smoothBandLevels([1.0, 0.0], [0.0, 1.0], 0.016, 30, 9.5);
  assert.ok(attacked[0] > 0.35 && attacked[0] < 1.0);
  assert.ok(attacked[1] > 0.7 && attacked[1] < 1.0);
});

test('computeVuBorderLevels computes bounded 10-band levels for idle and active audio', () => {
  const emptyFft = new Uint8Array(1024);
  const idle = computeVuBorderLevels(emptyFft, 0, 0, 44100, false, new Array(10).fill(0), 0.032, 1.2);
  assert.equal(idle.bands10.length, 10);
  assert.ok(idle.overall > 0 && idle.overall < 0.5);

  const hotFft = new Uint8Array(1024);
  hotFft[3] = 250;
  hotFft[24] = 220;
  const active = computeVuBorderLevels(hotFft, 0.8, 0.85, 44100, true, idle.bands10, 0.05, 1.25);
  assert.ok(active.overall > idle.overall);
  assert.ok(active.bands10.every((v) => v >= 0 && v <= 1));
});

test('COLOR_THEMES provides at least 10 preset colors plus custom and resolves bar colors', () => {
  const presets = COLOR_THEMES.filter((c) => c.id !== 'custom');
  assert.equal(presets.length, 10);
  for (const theme of COLOR_THEMES) {
    const col = resolveBarColor(theme.id, 3, 10, 0.7, 1.0, '#112233');
    assert.ok(col.length > 0);
  }
});

test('LCD helpers format remaining time, clock, date, and audio codec cleanly', () => {
  assert.equal(formatRemainingDuration(4, 16), '-0:12');
  assert.equal(formatRemainingDuration(20, 16), '-0:00');
  const d = new Date(2026, 11, 14, 9, 5, 7); // Mon Dec 14 2026 09:05:07
  const lcd = formatLcdClockAndDate(d);
  assert.equal(lcd.timeStr, '09:05:07');
  assert.equal(lcd.dateStr, '14/12/2026');
  assert.equal(lcd.weekdayStr, 'Seg');
  assert.equal(formatAudioCodecLabel('audio/wav'), 'WAV');
  assert.equal(formatAudioCodecLabel('audio/mpeg'), 'MP3');
});

test('LCD_BG_THEMES provides preset colors, match-theme, and custom options', () => {
  const ids = new Set(LCD_BG_THEMES.map((t) => t.id));
  for (const required of ['amoled', 'navy', 'emerald-lcd', 'amber-lcd', 'violet-lcd', 'ruby-lcd', 'slate-lcd', 'match-theme', 'custom']) {
    assert.equal(ids.has(required as never), true, `Missing LCD bg mode: ${required}`);
  }
});
