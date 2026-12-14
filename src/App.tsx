import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Gauge,
  Maximize2,
  Minimize2,
  Music2,
  Palette,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ColorThemeId,
  LcdBgModeId,
  MilkPresetItem,
  RepeatMode,
  StudioRackTab,
  TrackItem,
  VuModeId,
} from './types/audio';
import { studioAudio } from './utils/audioEngine';
import {
  COLOR_THEMES,
  EQ_PRESETS,
  VU_MODES,
  clampGainDb,
  computeVuBorderLevels,
  formatDuration,
  formatRemainingDuration,
  getMilkDropOverlayType,
  isMilkDropMode,
  isMilkDropPresetSelectable,
} from './utils/eqLogic';
import { cleanTrackNameFromFile, extractId3Tags } from './utils/id3Parser';
import {
  convertMilkFileToPreset,
  getBuiltinMilkPresets,
  resolveMilkPresetData,
} from './utils/milkdropCatalog';
import {
  clearPermanentFolder,
  deleteImportedMilkPreset,
  deletePermanentTrack,
  loadCustomFolders,
  loadImportedMilkPresets,
  loadPermanentTracks,
  loadStudioPrefs,
  saveCustomFolders,
  saveDirectoryHandle,
  saveImportedMilkPreset,
  savePermanentTracksBatch,
  saveStudioPrefs,
} from './utils/storage';
import { VuCanvasStage } from './components/VuCanvasStage';
import { MilkDropStage } from './components/MilkDropStage';
import { EqualizerPanel } from './components/EqualizerPanel';
import { PermanentLibraryPanel } from './components/PermanentLibraryPanel';
import { MilkDropPanel } from './components/MilkDropPanel';
import { TransportVuBars } from './components/TransportVuBars';
import { PlayerLcdDisplay } from './components/PlayerLcdDisplay';

async function readAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const temp = document.createElement('audio');
    const url = URL.createObjectURL(blob);
    let settled = false;
    const finish = (val: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(0), 1500);
    temp.preload = 'metadata';
    temp.onloadedmetadata = () => {
      finish(Number.isFinite(temp.duration) ? temp.duration : 0);
    };
    temp.onerror = () => finish(0);
    temp.src = url;
  });
}

async function compressGalleryImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/svg+xml' || dataUrl.length < 180000) {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 960;
      const maxH = 480;
      const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export default function App() {
  const initialPrefs = useMemo(() => loadStudioPrefs(), []);
  const builtinMilkPresets = useMemo(() => getBuiltinMilkPresets(), []);

  const [permanentTracks, setPermanentTracks] = useState<TrackItem[]>([]);
  const [customFolders, setCustomFolders] = useState<string[]>(() => loadCustomFolders());
  const [importedMilkPresets, setImportedMilkPresets] = useState<MilkPresetItem[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string>(initialPrefs.lastTrackId);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [muted, setMuted] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialPrefs.repeatMode);
  const [shuffle, setShuffle] = useState(initialPrefs.shuffle);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  const [eqGains, setEqGains] = useState<number[]>(initialPrefs.eqGains);
  const [eqEnabled, setEqEnabled] = useState(initialPrefs.eqEnabled);
  const [preampDb, setPreampDb] = useState(initialPrefs.preampDb);
  const [activeEqPresetId, setActiveEqPresetId] = useState(initialPrefs.activeEqPresetId);

  const [vuMode, setVuMode] = useState<VuModeId>(initialPrefs.vuMode);
  const [colorTheme, setColorTheme] = useState<ColorThemeId>(initialPrefs.colorTheme);
  const [customColor, setCustomColor] = useState<string>(initialPrefs.customColor);
  const [lcdBgMode, setLcdBgMode] = useState<LcdBgModeId>(initialPrefs.lcdBgMode);
  const [lcdCustomBgColor, setLcdCustomBgColor] = useState<string>(initialPrefs.lcdCustomBgColor);
  const [lcdBgImage, setLcdBgImage] = useState<string | null>(initialPrefs.lcdBgImage);
  const [rackTab, setRackTab] = useState<StudioRackTab>('library');
  const [stageFullscreen, setStageFullscreen] = useState(false);

  const [activeMilkPreset, setActiveMilkPreset] = useState<MilkPresetItem>(() => {
    const match = builtinMilkPresets.find((p) => p.id === initialPrefs.activeMilkPresetId);
    return match ?? builtinMilkPresets[0];
  });
  const [milkAutoCycle, setMilkAutoCycle] = useState(initialPrefs.milkAutoCycle);

  const [importingAudio, setImportingAudio] = useState(false);
  const [importAudioStatus, setImportAudioStatus] = useState<string | null>(null);
  const quickUploadRef = useRef<HTMLInputElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const allTracks = permanentTracks;

  const activeTrack = useMemo(
    () => allTracks.find((t) => t.id === activeTrackId) ?? allTracks[0],
    [allTracks, activeTrackId]
  );

  const activeTrackIndex = useMemo(() => {
    if (allTracks.length === 0 || !activeTrack) return -1;
    return allTracks.findIndex((t) => t.id === activeTrack.id);
  }, [allTracks, activeTrack]);

  const activeThemeMeta = useMemo(
    () => COLOR_THEMES.find((c) => c.id === colorTheme) ?? COLOR_THEMES[0],
    [colorTheme]
  );

  const effectivePrimaryColor =
    colorTheme === 'custom' ? customColor : activeThemeMeta.primary;

  const accentButtonClass = useMemo(() => {
    if (colorTheme === 'rainbow-dynamic') return 'btn-rainbow-active';
    if (colorTheme === 'rainbow') return 'btn-rainbow-static';
    if (colorTheme === 'amber-studio')
      return 'border-amber-400/50 bg-amber-400 text-slate-950 font-semibold';
    if (colorTheme === 'ruby-neon')
      return 'border-rose-400/50 bg-rose-500 text-white font-semibold';
    if (colorTheme === 'emerald')
      return 'border-emerald-400/50 bg-emerald-400 text-slate-950 font-semibold';
    if (colorTheme === 'violet-plasma')
      return 'border-purple-400/50 bg-purple-500 text-white font-semibold';
    if (colorTheme === 'cobalt-laser')
      return 'border-blue-400/50 bg-blue-500 text-white font-semibold';
    if (colorTheme === 'magenta-synth')
      return 'border-fuchsia-400/50 bg-fuchsia-400 text-slate-950 font-semibold';
    if (colorTheme === 'ice-silver')
      return 'border-slate-200/60 bg-slate-200 text-slate-950 font-semibold';
    if (colorTheme === 'custom')
      return 'border-white/30 bg-[var(--accent-primary)] text-slate-950 font-semibold';
    return 'border-cyan-400/50 bg-cyan-400 text-slate-950 font-semibold';
  }, [colorTheme]);

  // Sync CSS accent & LCD background variables
  useEffect(() => {
    document.documentElement.style.setProperty('--accent-primary', effectivePrimaryColor);
  }, [effectivePrimaryColor]);

  useEffect(() => {
    document.documentElement.style.setProperty('--lcd-bg-custom', lcdCustomBgColor);
  }, [lcdCustomBgColor]);

  // Drive live 60fps audio-reactive VU button borders via CSS custom properties (zero React re-renders)
  const vuBorderRef = useRef({ isPlaying, colorTheme });
  vuBorderRef.current = { isPlaying, colorTheme };

  useEffect(() => {
    const rootStyle = document.documentElement.style;
    let rafId = 0;
    let lastTime = performance.now();
    let prevBands = new Array<number>(10).fill(0.22);
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const { isPlaying: playing, colorTheme: theme } = vuBorderRef.current;
      const frame = studioAudio.getAnalysisFrame();
      const { bands10, overall } = computeVuBorderLevels(
        frame.freqData,
        frame.rmsLeft,
        frame.rmsRight,
        frame.sampleRate,
        playing,
        prevBands,
        dt,
        now * 0.001
      );
      prevBands = bands10;

      rootStyle.setProperty('--vu-level', overall.toFixed(3));
      for (let i = 0; i < 10; i++) {
        rootStyle.setProperty(`--vu-b${i}`, bands10[i].toFixed(3));
      }

      if (theme === 'rainbow-dynamic') {
        phase = (phase + dt * (playing ? 34 + overall * 95 : 14)) % 200;
        rootStyle.setProperty('--vu-phase', `${phase.toFixed(1)}%`);
      } else if (playing) {
        phase = (phase + dt * (10 + overall * 40)) % 200;
        rootStyle.setProperty('--vu-phase', `${phase.toFixed(1)}%`);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Load persisted permanent tracks & .milk presets from IndexedDB on boot
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [tracks, milkList] = await Promise.all([
        loadPermanentTracks(),
        loadImportedMilkPresets(),
      ]);
      if (!alive) return;
      setPermanentTracks(tracks);
      setImportedMilkPresets(milkList);

      if (initialPrefs.activeMilkPresetId) {
        const found =
          milkList.find((m) => m.id === initialPrefs.activeMilkPresetId) ??
          builtinMilkPresets.find((m) => m.id === initialPrefs.activeMilkPresetId);
        if (found) setActiveMilkPreset(found);
      }
    })();
    return () => {
      alive = false;
    };
  }, [builtinMilkPresets, initialPrefs.activeMilkPresetId]);

  // Persist user preferences
  useEffect(() => {
    saveStudioPrefs({
      eqGains,
      eqEnabled,
      preampDb,
      activeEqPresetId,
      vuMode,
      colorTheme,
      customColor,
      volume,
      repeatMode,
      shuffle,
      activeMilkPresetId: activeMilkPreset?.id ?? '',
      milkAutoCycle,
      lastTrackId: activeTrack?.id ?? '',
      lcdBgMode,
      lcdCustomBgColor,
      lcdBgImage,
    });
  }, [
    eqGains,
    eqEnabled,
    preampDb,
    activeEqPresetId,
    vuMode,
    colorTheme,
    customColor,
    volume,
    repeatMode,
    shuffle,
    activeMilkPreset,
    milkAutoCycle,
    activeTrack,
    lcdBgMode,
    lcdCustomBgColor,
    lcdBgImage,
  ]);

  // Apply real Web Audio EQ gains whenever changed
  useEffect(() => {
    studioAudio.setEqGains(eqGains, eqEnabled, preampDb);
  }, [eqGains, eqEnabled, preampDb]);

  // Apply volume & mute
  useEffect(() => {
    studioAudio.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  // Apply playback speed
  useEffect(() => {
    studioAudio.element.playbackRate = playbackRate;
  }, [playbackRate]);

  const playTrack = useCallback(async (track: TrackItem) => {
    if (!track.audioUrl) return;
    const el = studioAudio.element;
    await studioAudio.resumeContext();
    studioAudio.setEqGains(eqGains, eqEnabled, preampDb);
    pendingSeekRef.current = null;
    if (el.src !== track.audioUrl) {
      el.src = track.audioUrl;
    }
    el.currentTime = 0;
    el.playbackRate = playbackRate;
    setCurrentTime(0);
    setDuration(track.duration || 0);
    setLoopA(null);
    setLoopB(null);
    setActiveTrackId(track.id);
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [eqGains, eqEnabled, preampDb, playbackRate]);

  // Load initial/active track URL into audio element cleanly without autoplay errors
  useEffect(() => {
    const el = studioAudio.element;
    if (activeTrack?.audioUrl && el.src !== activeTrack.audioUrl && !isPlaying) {
      el.src = activeTrack.audioUrl;
      setCurrentTime(0);
      setDuration(activeTrack.duration || 0);
    }
  }, [activeTrack, isPlaying]);

  const handleNext = useCallback(() => {
    if (allTracks.length === 0) return;
    const idx = allTracks.findIndex((t) => t.id === activeTrack?.id);
    let nextIdx = (idx + 1) % allTracks.length;
    if (shuffle && allTracks.length > 1) {
      nextIdx = Math.floor(Math.random() * allTracks.length);
      if (nextIdx === idx) nextIdx = (idx + 1) % allTracks.length;
    }
    void playTrack(allTracks[nextIdx]);
  }, [allTracks, activeTrack, shuffle, playTrack]);

  const handlePrev = useCallback(() => {
    if (allTracks.length === 0) return;
    if (studioAudio.element.currentTime > 3) {
      studioAudio.element.currentTime = 0;
      return;
    }
    const idx = allTracks.findIndex((t) => t.id === activeTrack?.id);
    const prevIdx = (idx - 1 + allTracks.length) % allTracks.length;
    void playTrack(allTracks[prevIdx]);
  }, [allTracks, activeTrack, playTrack]);

  const handleStop = useCallback(() => {
    const el = studioAudio.element;
    pendingSeekRef.current = null;
    el.pause();
    el.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  }, []);

  const handleSeekAbsolute = useCallback(
    (seconds: number) => {
      if (!activeTrack) return;
      const el = studioAudio.element;
      const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
      const safeMax = maxDur > 0.5 ? maxDur - 0.25 : maxDur;
      const target = Math.max(0, Math.min(safeMax || 0, seconds));
      setCurrentTime(target);
      if (el.readyState >= 1) {
        el.currentTime = target;
        pendingSeekRef.current = null;
      } else {
        pendingSeekRef.current = target;
      }
    },
    [activeTrack, duration]
  );

  const handleSeekRelative = useCallback(
    (deltaSec: number) => {
      if (!activeTrack) return;
      const el = studioAudio.element;
      const baseTime =
        pendingSeekRef.current !== null ? pendingSeekRef.current : el.currentTime || currentTime || 0;
      handleSeekAbsolute(baseTime + deltaSec);
    },
    [activeTrack, currentTime, handleSeekAbsolute]
  );

  const handleCyclePlaybackRate = useCallback(() => {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    const idx = rates.indexOf(playbackRate);
    const next = rates[(idx + 1) % rates.length];
    setPlaybackRate(next);
  }, [playbackRate]);

  const handleToggleLoopAB = useCallback(() => {
    if (!activeTrack) return;
    const cur = studioAudio.element.currentTime || currentTime || 0;
    const maxDur = Number.isFinite(studioAudio.element.duration) && studioAudio.element.duration > 0
      ? studioAudio.element.duration
      : duration;
    if (loopA === null) {
      setLoopA(cur);
    } else if (loopB === null) {
      const bPoint = cur > loopA + 0.35 ? cur : Math.min(maxDur || loopA + 4, loopA + 4);
      setLoopB(bPoint);
    } else {
      setLoopA(null);
      setLoopB(null);
    }
  }, [activeTrack, loopA, loopB, duration, currentTime]);

  // Wire HTMLAudioElement events
  useEffect(() => {
    const el = studioAudio.element;
    const onTime = () => {
      const cur = el.currentTime || 0;
      if (loopA !== null && loopB !== null && loopB > loopA && cur >= loopB) {
        el.currentTime = loopA;
        setCurrentTime(loopA);
        return;
      }
      setCurrentTime(cur);
    };
    const onMeta = () => {
      setDuration(el.duration || activeTrack?.duration || 0);
      if (pendingSeekRef.current !== null) {
        el.currentTime = pendingSeekRef.current;
        setCurrentTime(pendingSeekRef.current);
        pendingSeekRef.current = null;
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (repeatMode === 'one') {
        el.currentTime = 0;
        void el.play();
      } else if (repeatMode === 'all' || allTracks.length > 1) {
        handleNext();
      } else {
        setIsPlaying(false);
      }
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);

    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, [activeTrack, repeatMode, allTracks.length, handleNext, loopA, loopB]);

  // MilkDrop2 Auto-cycle preset timer
  useEffect(() => {
    if (!milkAutoCycle || !isMilkDropPresetSelectable(vuMode) || !isPlaying) return;
    const pool = [...importedMilkPresets, ...builtinMilkPresets];
    if (pool.length <= 1) return;
    const timer = window.setInterval(() => {
      const next = pool[Math.floor(Math.random() * pool.length)];
      setActiveMilkPreset(next);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [milkAutoCycle, vuMode, isPlaying, importedMilkPresets, builtinMilkPresets]);

  const togglePlayPause = async () => {
    if (!activeTrack?.audioUrl) return;
    const el = studioAudio.element;
    await studioAudio.resumeContext();
    studioAudio.setEqGains(eqGains, eqEnabled, preampDb);
    if (!el.src) {
      el.src = activeTrack.audioUrl;
    }
    if (el.paused) {
      try {
        if (pendingSeekRef.current !== null && el.readyState >= 1) {
          el.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleCreateFolder = useCallback((folderName: string) => {
    const clean = folderName.trim();
    if (!clean) return;
    setCustomFolders((prev) => {
      const next = prev.includes(clean) ? prev : [...prev, clean];
      saveCustomFolders(next);
      return next;
    });
  }, []);

  const isSupportedAudioFile = (file: File) =>
    file.type.startsWith('audio/') ||
    /\.(mp3|wav|ogg|flac|m4a|aac|opus|wma|webm|3gp|amr|alac|aiff)$/i.test(file.name);

  const handleImportAudioFiles = async (files: FileList | File[], folderName: string) => {
    const targetFolder = folderName.trim() || 'Minha Pasta Permanente';
    handleCreateFolder(targetFolder);
    const audioFiles = Array.from(files).filter(isSupportedAudioFile);
    if (audioFiles.length === 0) {
      setImportAudioStatus('Nenhum arquivo de áudio compatível encontrado.');
      return;
    }

    setImportingAudio(true);
    setImportAudioStatus(`Importando 0 de ${audioFiles.length} músicas para "${targetFolder}"...`);
    let addedCount = 0;

    try {
      const batchSize = 8;
      for (let i = 0; i < audioFiles.length; i += batchSize) {
        const chunk = audioFiles.slice(i, i + batchSize);
        const records = await Promise.all(
          chunk.map(async (file, offset) => {
            const tags = await extractId3Tags(file);
            const fallback = cleanTrackNameFromFile(file.name);
            const dur = await readAudioDuration(file);
            const id = `track-${Date.now()}-${i + offset}-${Math.random().toString(36).slice(2, 7)}`;
            return {
              id,
              title: tags.title || fallback.title,
              artist: tags.artist || fallback.artist,
              album: tags.album || targetFolder,
              year: tags.year,
              duration: dur,
              folderName: targetFolder,
              coverUrl: tags.coverDataUrl,
              mimeType: file.type || 'audio/mpeg',
              sizeBytes: file.size,
              createdAt: Date.now() + i + offset,
              blob: file,
            };
          })
        );

        await savePermanentTracksBatch(records);
        const trackItems: TrackItem[] = records.map((rec) => ({
          ...rec,
          sourceType: 'indexeddb',
          audioUrl: URL.createObjectURL(rec.blob),
        }));
        setPermanentTracks((prev) => [...prev, ...trackItems]);
        addedCount += records.length;
        setImportAudioStatus(
          `Importando ${addedCount} de ${audioFiles.length} músicas em "${targetFolder}"...`
        );
      }

      setImportAudioStatus(
        `${addedCount} música(s) salva(s) permanentemente em "${targetFolder}".`
      );
    } catch {
      setImportAudioStatus('Erro ao salvar músicas na pasta permanente.');
    } finally {
      setImportingAudio(false);
    }
  };

  const handleImportFolderWithSubfolders = async (files: FileList) => {
    const audioFiles = Array.from(files).filter(isSupportedAudioFile);
    if (audioFiles.length === 0) {
      setImportAudioStatus('Nenhum arquivo de áudio encontrado na pasta selecionada.');
      return;
    }

    const firstRel = (audioFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const rootParts = firstRel.split('/').filter(Boolean);
    const rootFolderName = rootParts[0] || 'Pasta do Celular';
    await handleImportAudioFiles(audioFiles, rootFolderName);
  };

  const handleLinkDirectoryPicker = async (fallbackToInput: () => void) => {
    const picker = (window as unknown as {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    }).showDirectoryPicker;
    if (!picker) {
      fallbackToInput();
      return;
    }
    try {
      setImportingAudio(true);
      const dirHandle = await picker();
      await saveDirectoryHandle({
        id: `dir-${dirHandle.name}`,
        name: dirHandle.name,
        handle: dirHandle,
        linkedAt: Date.now(),
      });

      const collected: File[] = [];
      const walkDir = async (handle: FileSystemDirectoryHandle) => {
        for await (const entry of (handle as unknown as {
          values(): AsyncIterable<FileSystemHandle>;
        }).values()) {
          if (entry.kind === 'file') {
            const file = await (entry as FileSystemFileHandle).getFile();
            if (isSupportedAudioFile(file)) {
              collected.push(file);
            }
          } else if (entry.kind === 'directory') {
            await walkDir(entry as FileSystemDirectoryHandle);
          }
        }
      };

      await walkDir(dirHandle);
      await handleImportAudioFiles(collected, dirHandle.name);
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName !== 'AbortError') {
        // Inside iframes or restricted mobile WebViews, showDirectoryPicker throws SecurityError; fall back cleanly!
        setImportingAudio(false);
        fallbackToInput();
        return;
      }
    } finally {
      setImportingAudio(false);
    }
  };

  const handleDeleteTrack = async (id: string) => {
    const removed = permanentTracks.find((t) => t.id === id);
    await deletePermanentTrack(id);
    if (removed?.audioUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(removed.audioUrl);
    }
    const remaining = permanentTracks.filter((t) => t.id !== id);
    setPermanentTracks(remaining);
    if (activeTrack?.id === id) {
      handleStop();
      const nextTrack = remaining[0];
      if (nextTrack?.audioUrl) {
        studioAudio.element.src = nextTrack.audioUrl;
        setActiveTrackId(nextTrack.id);
        setDuration(nextTrack.duration || 0);
      } else {
        studioAudio.element.removeAttribute('src');
        studioAudio.element.load();
        setActiveTrackId('');
        setDuration(0);
      }
    }
  };

  const handleClearFolder = async (folderName: string) => {
    const removedTracks = permanentTracks.filter((t) => t.folderName === folderName);
    await clearPermanentFolder(folderName);
    for (const t of removedTracks) {
      if (t.audioUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(t.audioUrl);
      }
    }
    const remaining = permanentTracks.filter((t) => t.folderName !== folderName);
    setPermanentTracks(remaining);
    if (activeTrack && removedTracks.some((t) => t.id === activeTrack.id)) {
      handleStop();
      const nextTrack = remaining[0];
      if (nextTrack?.audioUrl) {
        studioAudio.element.src = nextTrack.audioUrl;
        setActiveTrackId(nextTrack.id);
        setDuration(nextTrack.duration || 0);
      } else {
        studioAudio.element.removeAttribute('src');
        studioAudio.element.load();
        setActiveTrackId('');
        setDuration(0);
      }
    }
    setCustomFolders((prev) => {
      const filtered = prev.filter((f) => f !== folderName);
      const next = filtered.length > 0 ? filtered : ['Minha Pasta Permanente'];
      saveCustomFolders(next);
      return next;
    });
  };

  const handleSelectLcdBgPhoto = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    try {
      const url = await compressGalleryImage(file);
      if (url) setLcdBgImage(url);
    } catch {
      // ignore invalid image
    }
  }, []);

  const handleImportMilkFiles = async (files: FileList) => {
    const converted: MilkPresetItem[] = [];
    for (const file of Array.from(files)) {
      const text = await file.text();
      const item = await convertMilkFileToPreset(file.name, text);
      await saveImportedMilkPreset(item);
      converted.push(item);
    }
    if (converted.length > 0) {
      setImportedMilkPresets((prev) => [...converted, ...prev]);
      setActiveMilkPreset(converted[0]);
      setVuMode('milkdrop2');
    }
  };

  const handleDeleteImportedMilk = async (id: string) => {
    await deleteImportedMilkPreset(id);
    setImportedMilkPresets((prev) => prev.filter((m) => m.id !== id));
  };

  const resolvedActiveMilkData = useMemo(
    () => resolveMilkPresetData(activeMilkPreset, builtinMilkPresets),
    [activeMilkPreset, builtinMilkPresets]
  );

  const cycleMilkPreset = (dir: -1 | 1) => {
    const pool = [...importedMilkPresets, ...builtinMilkPresets];
    if (pool.length === 0) return;
    const idx = pool.findIndex((p) => p.id === activeMilkPreset.id);
    const nextIdx = idx < 0 ? 0 : (idx + dir + pool.length) % pool.length;
    setActiveMilkPreset(pool[nextIdx]);
  };

  return (
    <div
      data-playing={isPlaying ? 'true' : 'false'}
      data-vu-mode={vuMode}
      data-color-theme={colorTheme}
      className="min-h-screen bg-[#05070b] text-slate-100 flex flex-col"
    >
      {/* Hidden quick upload input for header CTA */}
      <input
        ref={quickUploadRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.wma,.webm"
        multiple
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportAudioFiles(e.target.files, customFolders[0] || 'Minha Pasta Permanente');
            setRackTab('library');
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Top Bar Contract: Brand wordmark — Nav links — 1 Primary Action */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#05070b]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-2 sm:px-5">
          <a
            href="#top"
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            VFD Studio
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => setRackTab('library')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                rackTab === 'library' ? 'text-white underline underline-offset-8' : ''
              }`}
            >
              Pasta Permanente
            </button>
            <button
              type="button"
              onClick={() => setRackTab('equalizer')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                rackTab === 'equalizer' ? 'text-white underline underline-offset-8' : ''
              }`}
            >
              Equalizador 10B
            </button>
            <button
              type="button"
              onClick={() => {
                setRackTab('milkdrop');
                if (!isMilkDropMode(vuMode)) setVuMode('milkdrop2');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                rackTab === 'milkdrop' ? 'text-white underline underline-offset-8' : ''
              }`}
            >
              MilkDrop2 (52K)
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => quickUploadRef.current?.click()}
              data-vu-band="2"
              data-vu-active="true"
              className={`vu-btn-border min-h-[34px] flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${accentButtonClass}`}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Adicionar Músicas
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main
        id="top"
        className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-3.5 p-3 sm:p-4 lg:flex-row lg:items-start"
      >
        {/* Left/Center Main Stage: VU Selector, Color Picker, Stage, 10-Bar VFD AMOLED & Transport */}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {/* VU Effects & Rainbow Color Toolbar */}
          <section
            aria-label="Controles de Efeitos VU e Cores"
            className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0b0f17] p-2.5"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              {/* VU Mode Dropdown */}
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <label
                  htmlFor="vu-mode-select"
                  className="text-[11px] font-medium text-slate-300 whitespace-nowrap shrink-0"
                >
                  Efeito VU:
                </label>
                <select
                  id="vu-mode-select"
                  value={vuMode}
                  onChange={(e) => setVuMode(e.target.value as VuModeId)}
                  className="min-h-[32px] min-w-0 w-full sm:max-w-xs rounded-lg border border-white/15 bg-[#05070b] px-2.5 py-1 text-xs font-medium text-white focus:border-cyan-400 focus:outline-none"
                >
                  {VU_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 10 Colors Selector for All Buttons & VU */}
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300 whitespace-nowrap shrink-0">
                  <Palette className="h-3.5 w-3.5" />
                  10 Cores Botões &amp; VU:
                </span>

                {/* 10 quick-tap color buttons */}
                <div
                  role="group"
                  aria-label="10 cores para todos os botões"
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070b] p-1"
                >
                  {COLOR_THEMES.slice(0, 10).map((theme, idx) => {
                    const selected = colorTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        title={theme.label}
                        aria-label={`Cor ${theme.label}`}
                        aria-pressed={selected}
                        data-swatch-theme={theme.id}
                        data-vu-band={String(idx % 10)}
                        data-vu-active={selected ? 'true' : 'false'}
                        onClick={() => setColorTheme(theme.id)}
                        className={`vu-btn-border h-5 w-5 rounded border transition-transform ${
                          selected ? 'scale-110 ring-1 ring-white' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>

                <select
                  aria-label="Cor das barras VU e dos botões"
                  value={colorTheme}
                  onChange={(e) => setColorTheme(e.target.value as ColorThemeId)}
                  className="min-h-[32px] min-w-[148px] flex-1 sm:flex-initial rounded-lg border border-white/15 bg-[#05070b] px-2 py-1 text-xs font-medium text-white focus:border-cyan-400 focus:outline-none"
                >
                  {COLOR_THEMES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>

                {colorTheme === 'custom' && (
                  <input
                    type="color"
                    aria-label="Escolher cor personalizada"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="h-8 w-9 shrink-0 cursor-pointer rounded border border-white/20 bg-transparent p-0.5"
                  />
                )}
              </div>
            </div>

            {/* Compact grouped 1-tap VU Effects dock */}
            <div
              role="group"
              aria-label="Botões de Efeitos VU"
              className="flex items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#05070b] p-1 sm:flex-wrap sm:overflow-visible"
            >
              {VU_MODES.map((mode, idx) => {
                const active = vuMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    data-vu-band={String(idx % 10)}
                    data-vu-active={active ? 'true' : 'false'}
                    onClick={() => setVuMode(mode.id)}
                    className={`vu-btn-border min-h-[26px] shrink-0 rounded border px-2 py-0.5 text-[11px] leading-tight transition-all whitespace-nowrap ${
                      active
                        ? accentButtonClass
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {mode.shortLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Main Visualizer Viewport */}
          <section
            aria-label="Visualizador Principal"
            className={`relative overflow-hidden rounded-xl border border-white/10 bg-[#030509] ${
              stageFullscreen
                ? 'fixed inset-3 z-50 flex flex-col'
                : 'h-[235px] sm:h-[265px] lg:h-[285px]'
            }`}
          >
            <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-black/75 p-0.5">
              {isMilkDropPresetSelectable(vuMode) && (
                <>
                  <button
                    type="button"
                    aria-label="Preset MilkDrop anterior"
                    data-vu-band="3"
                    onClick={() => cycleMilkPreset(-1)}
                    className="vu-btn-border h-7 w-7 flex items-center justify-center rounded border text-white hover:bg-white/15"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo preset MilkDrop"
                    data-vu-band="6"
                    onClick={() => cycleMilkPreset(1)}
                    className="vu-btn-border h-7 w-7 flex items-center justify-center rounded border text-white hover:bg-white/15"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={stageFullscreen ? 'Sair da tela cheia' : 'Expandir visualizador'}
                data-vu-band="8"
                onClick={() => setStageFullscreen((s) => !s)}
                className="vu-btn-border h-7 w-7 flex items-center justify-center rounded border text-white hover:bg-white/15"
              >
                {stageFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {isMilkDropMode(vuMode) ? (
              <MilkDropStage
                presetData={resolvedActiveMilkData}
                presetName={activeMilkPreset?.name ?? 'MilkDrop2'}
                trackTitle={`${activeTrack?.artist ?? ''} - ${activeTrack?.title ?? ''}`}
                isPlaying={isPlaying}
                vuOverlay={getMilkDropOverlayType(vuMode)}
                colorTheme={colorTheme}
                customColor={customColor}
              />
            ) : (
              <VuCanvasStage
                mode={vuMode}
                colorTheme={colorTheme}
                customColor={customColor}
                isPlaying={isPlaying}
                coverUrl={activeTrack?.coverUrl}
                trackTitle={activeTrack?.title ?? ''}
              />
            )}
          </section>

          {/* Player LCD Display + Detailed Playback Controls */}
          <section
            aria-label="Controles de Reprodução"
            className="rounded-xl border border-white/10 bg-[#0b0f17] p-3 flex flex-col gap-2.5"
          >
            {/* Detailed LCD Info Display (Album, Tracks, Clock, Date, Status) */}
            <PlayerLcdDisplay
              activeTrack={activeTrack}
              trackIndex={activeTrackIndex}
              totalTracks={allTracks.length}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              muted={muted}
              playbackRate={playbackRate}
              repeatMode={repeatMode}
              shuffle={shuffle}
              eqEnabled={eqEnabled}
              loopA={loopA}
              loopB={loopB}
              lcdBgMode={lcdBgMode}
              lcdCustomBgColor={lcdCustomBgColor}
              lcdBgImage={lcdBgImage}
              onChangeLcdBgMode={setLcdBgMode}
              onChangeLcdCustomBgColor={setLcdCustomBgColor}
              onSelectLcdBgPhoto={(file) => void handleSelectLcdBgPhoto(file)}
              onClearLcdBgPhoto={() => setLcdBgImage(null)}
              accentButtonClass={accentButtonClass}
            />

            {/* Detailed Transport, Seek +/-10s, Stop, A-B Loop, Speed & Volume Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Primary Transport Deck */}
              <div
                role="group"
                aria-label="Controles de faixa"
                className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#05070b] p-1"
              >
                <button
                  type="button"
                  title="Ordem aleatória"
                  aria-label="Ordem aleatória"
                  aria-pressed={shuffle}
                  data-vu-band="0"
                  data-vu-active={shuffle ? 'true' : 'false'}
                  onClick={() => setShuffle((s) => !s)}
                  className={`vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border transition-colors ${
                    shuffle
                      ? accentButtonClass
                      : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  title="Faixa anterior"
                  aria-label="Faixa anterior"
                  data-vu-band="1"
                  onClick={handlePrev}
                  className="vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border bg-white/[0.04] text-slate-200 hover:bg-white/10"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  title="Retroceder 10 segundos"
                  aria-label="Retroceder 10 segundos"
                  data-vu-band="2"
                  onClick={() => handleSeekRelative(-10)}
                  className="vu-btn-border h-8 px-2 flex items-center gap-0.5 rounded-md border bg-white/[0.04] font-mono-tabular text-[11px] font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  10s
                </button>

                <button
                  type="button"
                  title={isPlaying ? 'Pausar música' : 'Reproduzir música'}
                  aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
                  data-vu-band="4"
                  data-vu-active={isPlaying ? 'true' : 'false'}
                  onClick={() => void togglePlayPause()}
                  className={`vu-btn-border h-8 min-w-[44px] flex items-center justify-center rounded-md border px-3 transition-transform active:scale-95 ${accentButtonClass}`}
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  title="Parar reprodução"
                  aria-label="Parar reprodução"
                  data-vu-band="5"
                  onClick={handleStop}
                  className="vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border bg-white/[0.04] text-slate-200 hover:bg-white/10"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>

                <button
                  type="button"
                  title="Avançar 10 segundos"
                  aria-label="Avançar 10 segundos"
                  data-vu-band="6"
                  onClick={() => handleSeekRelative(10)}
                  className="vu-btn-border h-8 px-2 flex items-center gap-0.5 rounded-md border bg-white/[0.04] font-mono-tabular text-[11px] font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
                >
                  10s
                  <RotateCw className="h-3 w-3" />
                </button>

                <button
                  type="button"
                  title="Próxima faixa"
                  aria-label="Próxima faixa"
                  data-vu-band="7"
                  onClick={handleNext}
                  className="vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border bg-white/[0.04] text-slate-200 hover:bg-white/10"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  title="Modo de repetição"
                  aria-label="Modo de repetição"
                  data-vu-band="8"
                  data-vu-active={repeatMode !== 'off' ? 'true' : 'false'}
                  onClick={() =>
                    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                  }
                  className={`vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border transition-colors ${
                    repeatMode !== 'off'
                      ? accentButtonClass
                      : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-3.5 w-3.5" />
                  ) : (
                    <Repeat className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {/* Pro Controls: A-B Loop, Speed & Precision Volume */}
              <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-between sm:justify-end">
                <div
                  role="group"
                  aria-label="Controles avançados de reprodução"
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070b] p-1"
                >
                  <button
                    type="button"
                    title="Repetição de trecho A-B"
                    aria-label="Loop A-B"
                    data-vu-band="3"
                    data-vu-active={loopA !== null ? 'true' : 'false'}
                    onClick={handleToggleLoopAB}
                    className={`vu-btn-border h-8 px-2 flex items-center justify-center rounded-md border font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                      loopA !== null
                        ? accentButtonClass
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {loopA !== null && loopB !== null ? 'A-B ON' : loopA !== null ? 'A→B?' : 'A-B'}
                  </button>

                  <button
                    type="button"
                    title="Velocidade de reprodução"
                    aria-label="Velocidade de reprodução"
                    data-vu-band="7"
                    data-vu-active={playbackRate !== 1 ? 'true' : 'false'}
                    onClick={handleCyclePlaybackRate}
                    className={`vu-btn-border h-8 px-2 flex items-center gap-1 rounded-md border font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                      playbackRate !== 1
                        ? accentButtonClass
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Gauge className="h-3 w-3" />
                    {playbackRate.toFixed(2).replace(/\.00$/, '.0')}x
                  </button>
                </div>

                {/* Volume Control with tabular % readout */}
                <div className="flex items-center gap-1.5 w-36 sm:w-40">
                  <button
                    type="button"
                    aria-label={muted ? 'Ativar som' : 'Silenciar'}
                    data-vu-band="9"
                    onClick={() => setMuted((m) => !m)}
                    className="vu-btn-border h-8 w-8 flex items-center justify-center rounded-md border text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="Volume"
                    min={0}
                    max={1}
                    step={0.01}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      setMuted(false);
                      setVolume(Number(e.target.value));
                    }}
                    className="studio-slider flex-1 min-w-0"
                  />
                  <span className="w-8 text-right font-mono-tabular text-[11px] text-slate-300 shrink-0">
                    {muted ? '0%' : `${Math.round(volume * 100)}%`}
                  </span>
                </div>
              </div>
            </div>

            {/* Live VU Bars inside Play / Transport Deck */}
            <TransportVuBars
              isPlaying={isPlaying}
              colorTheme={colorTheme}
              customColor={customColor}
            />

            {/* Seek Timeline */}
            <div className="flex items-center gap-2.5">
              <span className="w-10 font-mono-tabular text-xs text-slate-300">
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Progresso da música"
                min={0}
                max={Math.max(1, duration || 1)}
                step={0.1}
                value={Math.min(currentTime, duration || 1)}
                onChange={(e) => {
                  handleSeekAbsolute(Number(e.target.value));
                }}
                className="studio-slider flex-1"
              />
              <span className="w-24 text-right font-mono-tabular text-xs text-slate-400">
                {formatRemainingDuration(currentTime, duration)} · {formatDuration(duration)}
              </span>
            </div>
          </section>
        </div>

        {/* Right Studio Rack: Pasta Permanente | Equalizador 10 Bandas | MilkDrop2 52K */}
        <aside
          aria-label="Rack de Biblioteca, Equalizador e MilkDrop2"
          className="w-full lg:w-[440px] xl:w-[470px] shrink-0 rounded-xl border border-white/10 bg-[#0b0f17] p-3 flex flex-col gap-3"
        >
          {/* Compact Grouped Rack Section Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#05070b] p-1">
            <button
              type="button"
              data-vu-band="1"
              data-vu-active={rackTab === 'library' ? 'true' : 'false'}
              onClick={() => setRackTab('library')}
              className={`vu-btn-border min-h-[34px] flex items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                rackTab === 'library'
                  ? accentButtonClass
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Music2 className="h-3.5 w-3.5 shrink-0" />
              Músicas
            </button>
            <button
              type="button"
              data-vu-band="5"
              data-vu-active={rackTab === 'equalizer' ? 'true' : 'false'}
              onClick={() => setRackTab('equalizer')}
              className={`vu-btn-border min-h-[34px] flex items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                rackTab === 'equalizer'
                  ? accentButtonClass
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0" />
              Equalizador
            </button>
            <button
              type="button"
              data-vu-band="8"
              data-vu-active={rackTab === 'milkdrop' ? 'true' : 'false'}
              onClick={() => setRackTab('milkdrop')}
              className={`vu-btn-border min-h-[34px] flex items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                rackTab === 'milkdrop'
                  ? accentButtonClass
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              MilkDrop2
            </button>
          </div>

          {rackTab === 'library' && (
            <PermanentLibraryPanel
              tracks={allTracks}
              customFolders={customFolders}
              activeTrackId={activeTrack?.id ?? ''}
              isPlaying={isPlaying}
              importing={importingAudio}
              importStatus={importAudioStatus}
              onSelectTrack={(t) => void playTrack(t)}
              onCreateFolder={handleCreateFolder}
              onImportFiles={handleImportAudioFiles}
              onImportFolderWithSubfolders={handleImportFolderWithSubfolders}
              onLinkDirectoryPicker={handleLinkDirectoryPicker}
              onDeleteTrack={(id) => void handleDeleteTrack(id)}
              onClearFolder={(name) => void handleClearFolder(name)}
              accentButtonClass={accentButtonClass}
            />
          )}

          {rackTab === 'equalizer' && (
            <EqualizerPanel
              gains={eqGains}
              eqEnabled={eqEnabled}
              preampDb={preampDb}
              activePresetId={activeEqPresetId}
              isPlaying={isPlaying}
              colorTheme={colorTheme}
              customColor={customColor}
              onChangeBand={(idx, db) => {
                setEqGains((prev) => {
                  const next = [...prev];
                  next[idx] = clampGainDb(db);
                  return next;
                });
                setActiveEqPresetId('custom');
              }}
              onChangePreamp={(db) => setPreampDb(clampGainDb(db))}
              onToggleEnabled={() => setEqEnabled((e) => !e)}
              onSelectPreset={(presetId) => {
                const found = EQ_PRESETS.find((p) => p.id === presetId);
                if (found) {
                  setEqGains([...found.gains]);
                  setActiveEqPresetId(found.id);
                  setEqEnabled(true);
                }
              }}
              onResetFlat={() => {
                setEqGains(new Array(10).fill(0));
                setPreampDb(0);
                setActiveEqPresetId('flat');
              }}
              accentButtonClass={accentButtonClass}
              accentHex={effectivePrimaryColor}
            />
          )}

          {rackTab === 'milkdrop' && (
            <MilkDropPanel
              builtinPresets={builtinMilkPresets}
              importedPresets={importedMilkPresets}
              activePreset={activeMilkPreset}
              autoCycle={milkAutoCycle}
              onToggleAutoCycle={() => setMilkAutoCycle((v) => !v)}
              onSelectPreset={(p) => setActiveMilkPreset(p)}
              onImportMilkFiles={handleImportMilkFiles}
              onDeleteImported={(id) => void handleDeleteImportedMilk(id)}
              onActivateMilkDropStage={() => {
                if (!isMilkDropPresetSelectable(vuMode)) setVuMode('milkdrop2');
              }}
              accentButtonClass={accentButtonClass}
            />
          )}
        </aside>
      </main>
    </div>
  );
}
