import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REALTIME_52K_TOTAL,
  exportPresetToMilkText,
  getRealtime52kPresetName,
  synthesizeRealtimePreset,
} from './milkdrop52k';
import type { MilkPresetItem } from '../types/audio';

const MOCK_BASE: MilkPresetItem[] = [
  {
    id: 'b1',
    name: 'Base Alpha',
    pack: 'base',
    presetData: {
      baseVals: { decay: 0.98, gammaadj: 2.0, zoom: 1.01, rot: 0.01 },
      shapes: [{ enabled: 1 }],
      waves: [{ enabled: 1 }],
      init_eqs_str: 'q1 = 1;',
      frame_eqs_str: 'zoom = zoom + 0.01*bass;',
      pixel_eqs_str: 'rot = rot + 0.02*rad;',
      warp: 'shader_body { ret = GetPixel(uv); }',
      comp: 'shader_body { ret = GetBlur1(uv); }',
    },
  },
  {
    id: 'b2',
    name: 'Base Beta',
    pack: 'extra',
    presetData: {
      baseVals: { decay: 0.95, gammaadj: 1.8, zoom: 1.04, rot: -0.02 },
      shapes: [],
      waves: [{ enabled: 1, samples: 512 }],
      init_eqs_str: '',
      frame_eqs_str: 'wave_r = sin(time);',
      pixel_eqs_str: '',
      warp: 'shader_body { ret = GetPixel(uv) * 0.98; }',
      comp: 'shader_body { ret = tex2D(sampler_main, uv).xyz; }',
    },
  },
];

test('REALTIME_52K_TOTAL equals 52,000 and names are deterministic and formatted', () => {
  assert.equal(REALTIME_52K_TOTAL, 52000);
  const first = getRealtime52kPresetName(0);
  const last = getRealtime52kPresetName(51999);
  assert.ok(first.startsWith('#00001 '));
  assert.ok(last.startsWith('#52000 '));
  assert.equal(getRealtime52kPresetName(1234), getRealtime52kPresetName(1234));
});

test('synthesizeRealtimePreset builds valid Butterchurn JSON deterministically across 52k indices', () => {
  const p1 = synthesizeRealtimePreset(0, MOCK_BASE);
  const p2 = synthesizeRealtimePreset(0, MOCK_BASE);
  const p3 = synthesizeRealtimePreset(41987, MOCK_BASE);

  assert.deepEqual(p1, p2);
  assert.notDeepEqual(p1, p3);
  assert.ok(p3.baseVals && typeof p3.baseVals === 'object');
  assert.ok(typeof p3.frame_eqs_str === 'string');
  assert.ok(typeof p3.warp === 'string');
});

test('exportPresetToMilkText outputs valid MilkDrop2 preset header and equations', () => {
  const preset = synthesizeRealtimePreset(42, MOCK_BASE);
  const milk = exportPresetToMilkText('Test Preset', preset);
  assert.ok(milk.includes('MILKDROP_PRESET_VERSION=201'));
  assert.ok(milk.includes('[preset00]'));
  assert.ok(milk.includes('per_frame_1='));
});
