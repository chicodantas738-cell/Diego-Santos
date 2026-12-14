import butterchurnPresetsBase from 'butterchurn-presets';
import butterchurnPresetsExtra from 'butterchurn-presets/lib/butterchurnPresetsExtra.min.js';
import butterchurnPresetsExtra2 from 'butterchurn-presets/lib/butterchurnPresetsExtra2.min.js';
import butterchurnPresetsMD1 from 'butterchurn-presets/lib/butterchurnPresetsMD1.min.js';
import { convertPreset } from 'milkdrop-preset-converter';
import type { MilkPresetItem, MilkPresetPack } from '../types/audio';
import {
  REALTIME_52K_TOTAL,
  getRealtime52kPresetName,
  synthesizeRealtimePreset,
} from './milkdrop52k';

function extractPackPresets(
  pkg: unknown,
  pack: MilkPresetPack
): MilkPresetItem[] {
  const mod = (pkg as { default?: { getPresets?: () => Record<string, Record<string, unknown>> } })?.default ?? (pkg as { getPresets?: () => Record<string, Record<string, unknown>> });
  if (!mod || typeof mod.getPresets !== 'function') return [];
  const rawMap = mod.getPresets();
  return Object.entries(rawMap).map(([name, presetData], idx) => ({
    id: `${pack}:${idx}:${name}`,
    name,
    pack,
    presetData,
  }));
}

let cachedBuiltinPresets: MilkPresetItem[] | null = null;

export function getBuiltinMilkPresets(): MilkPresetItem[] {
  if (cachedBuiltinPresets) return cachedBuiltinPresets;
  const base = extractPackPresets(butterchurnPresetsBase, 'base');
  const extra = extractPackPresets(butterchurnPresetsExtra, 'extra');
  const extra2 = extractPackPresets(butterchurnPresetsExtra2, 'extra2');
  const md1 = extractPackPresets(butterchurnPresetsMD1, 'md1');
  cachedBuiltinPresets = [...base, ...extra, ...extra2, ...md1];
  return cachedBuiltinPresets;
}

export function resolveMilkPresetData(
  item: MilkPresetItem,
  basePresets: MilkPresetItem[]
): Record<string, unknown> {
  if (item.presetData) return item.presetData;
  if (item.pack === 'realtime-52k' && typeof item.seedIndex === 'number') {
    return synthesizeRealtimePreset(item.seedIndex, basePresets);
  }
  return synthesizeRealtimePreset(0, basePresets);
}

export function createRealtime52kItem(index: number): MilkPresetItem {
  const safeIdx = Math.max(0, Math.min(REALTIME_52K_TOTAL - 1, Math.floor(index)));
  return {
    id: `52k:${safeIdx}`,
    name: getRealtime52kPresetName(safeIdx),
    pack: 'realtime-52k',
    seedIndex: safeIdx,
  };
}

export async function convertMilkFileToPreset(
  fileName: string,
  rawMilkText: string
): Promise<MilkPresetItem> {
  const cleanName = fileName.replace(/\.milk$/i, '').trim() || 'Preset Importado';
  const converterFn =
    typeof convertPreset === 'function'
      ? convertPreset
      : (convertPreset as unknown as { default?: typeof convertPreset })?.default;

  let converted: Record<string, unknown>;
  if (typeof converterFn === 'function') {
    converted = await converterFn(rawMilkText, cleanName);
  } else {
    throw new Error('Conversor .milk indisponível no navegador.');
  }

  return {
    id: `imported:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    pack: 'imported',
    presetData: converted,
    rawMilk: rawMilkText,
    createdAt: Date.now(),
  };
}
