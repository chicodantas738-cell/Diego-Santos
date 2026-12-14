import type {
  ColorThemeId,
  LcdBgModeId,
  MilkPresetItem,
  RepeatMode,
  TrackItem,
  VuModeId,
} from '../types/audio';
import { COLOR_THEMES, LCD_BG_THEMES, VU_MODES } from './eqLogic';

const DB_NAME = 'vfd_studio_permanent_db';
const DB_VERSION = 1;
const STORE_TRACKS = 'permanent_tracks';
const STORE_MILK = 'imported_milk_presets';
const STORE_HANDLES = 'folder_handles';

const PREFS_KEY = 'vfd_studio_prefs_v1';

export interface StoredTrackRecord {
  id: string;
  title: string;
  artist: string;
  album: string;
  year?: string;
  duration: number;
  folderName: string;
  coverUrl?: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  blob: Blob;
}

export interface StoredFolderHandleRecord {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  linkedAt: number;
}

export interface StudioPreferences {
  eqGains: number[];
  eqEnabled: boolean;
  preampDb: number;
  activeEqPresetId: string;
  vuMode: VuModeId;
  colorTheme: ColorThemeId;
  customColor: string;
  volume: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  activeMilkPresetId: string;
  milkAutoCycle: boolean;
  lastTrackId: string;
  lcdBgMode: LcdBgModeId;
  lcdCustomBgColor: string;
  lcdBgImage: string | null;
}

const DEFAULT_PREFS: StudioPreferences = {
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqEnabled: true,
  preampDb: 0,
  activeEqPresetId: 'flat',
  vuMode: 'bars-15-thin',
  colorTheme: 'rainbow',
  customColor: '#38bdf8',
  volume: 0.85,
  repeatMode: 'all',
  shuffle: false,
  activeMilkPresetId: '',
  milkAutoCycle: false,
  lastTrackId: '',
  lcdBgMode: 'amoled',
  lcdCustomBgColor: '#0c1e2e',
  lcdBgImage: null,
};

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MILK)) {
        db.createObjectStore(STORE_MILK, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePermanentTrack(record: StoredTrackRecord): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePermanentTracksBatch(records: StoredTrackRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    const store = tx.objectStore(STORE_TRACKS);
    for (const rec of records) {
      store.put(rec);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadPermanentTracks(): Promise<TrackItem[]> {
  try {
    const db = await openStudioDb();
    const records: StoredTrackRecord[] = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return records
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((rec) => ({
        id: rec.id,
        title: rec.title,
        artist: rec.artist,
        album: rec.album,
        year: rec.year,
        duration: rec.duration,
        folderName: rec.folderName,
        sourceType: 'indexeddb',
        coverUrl: rec.coverUrl,
        audioUrl: URL.createObjectURL(rec.blob),
        mimeType: rec.mimeType,
        sizeBytes: rec.sizeBytes,
        createdAt: rec.createdAt,
      }));
  } catch {
    return [];
  }
}

export async function deletePermanentTrack(id: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearPermanentFolder(folderName?: string): Promise<void> {
  const db = await openStudioDb();
  if (!folderName) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      tx.objectStore(STORE_TRACKS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  const records: StoredTrackRecord[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readonly');
    const req = tx.objectStore(STORE_TRACKS).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(STORE_TRACKS, 'readwrite');
  const store = tx.objectStore(STORE_TRACKS);
  for (const r of records) {
    if (r.folderName === folderName) store.delete(r.id);
  }
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveImportedMilkPreset(preset: MilkPresetItem): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MILK, 'readwrite');
    tx.objectStore(STORE_MILK).put(preset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadImportedMilkPresets(): Promise<MilkPresetItem[]> {
  try {
    const db = await openStudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MILK, 'readonly');
      const req = tx.objectStore(STORE_MILK).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteImportedMilkPreset(id: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MILK, 'readwrite');
    tx.objectStore(STORE_MILK).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveDirectoryHandle(record: StoredFolderHandleRecord): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadDirectoryHandles(): Promise<StoredFolderHandleRecord[]> {
  try {
    const db = await openStudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const req = tx.objectStore(STORE_HANDLES).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export function loadStudioPrefs(): StudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    const validVu = VU_MODES.some((m) => m.id === parsed.vuMode)
      ? (parsed.vuMode as VuModeId)
      : DEFAULT_PREFS.vuMode;
    const validColor = COLOR_THEMES.some((c) => c.id === parsed.colorTheme)
      ? (parsed.colorTheme as ColorThemeId)
      : DEFAULT_PREFS.colorTheme;
    const validLcdBg = LCD_BG_THEMES.some((b) => b.id === parsed.lcdBgMode)
      ? (parsed.lcdBgMode as LcdBgModeId)
      : DEFAULT_PREFS.lcdBgMode;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      vuMode: validVu,
      colorTheme: validColor,
      lcdBgMode: validLcdBg,
      lcdCustomBgColor:
        typeof parsed.lcdCustomBgColor === 'string' && parsed.lcdCustomBgColor
          ? parsed.lcdCustomBgColor
          : DEFAULT_PREFS.lcdCustomBgColor,
      lcdBgImage: typeof parsed.lcdBgImage === 'string' ? parsed.lcdBgImage : null,
      eqGains:
        Array.isArray(parsed.eqGains) && parsed.eqGains.length === 10
          ? parsed.eqGains
          : DEFAULT_PREFS.eqGains,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const FOLDERS_KEY = 'vfd_studio_custom_folders_v1';

export function loadCustomFolders(): string[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return ['Minha Pasta Permanente'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : ['Minha Pasta Permanente'];
  } catch {
    return ['Minha Pasta Permanente'];
  }
}

export function saveCustomFolders(folders: string[]): void {
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(Array.from(new Set(folders))));
  } catch {
    // ignore
  }
}

export function saveStudioPrefs(prefs: StudioPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}
