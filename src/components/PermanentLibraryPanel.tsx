import React, { useMemo, useRef, useState } from 'react';
import {
  Folder,
  FolderOpen,
  FolderPlus,
  Music2,
  Play,
  Plus,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { TrackItem } from '../types/audio';
import { formatDuration } from '../utils/eqLogic';

interface PermanentLibraryPanelProps {
  tracks: TrackItem[];
  customFolders: string[];
  activeTrackId: string;
  isPlaying: boolean;
  importing: boolean;
  importStatus: string | null;
  onSelectTrack: (track: TrackItem) => void;
  onCreateFolder: (folderName: string) => void;
  onImportFiles: (files: FileList | File[], folderName: string) => Promise<void>;
  onImportFolderWithSubfolders: (files: FileList) => Promise<void>;
  onLinkDirectoryPicker: (fallbackToInput: () => void) => Promise<void>;
  onDeleteTrack: (trackId: string) => void;
  onClearFolder: (folderName: string) => void;
  accentButtonClass: string;
}

const AUDIO_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.wma,.webm,.3gp,.amr';

export const PermanentLibraryPanel: React.FC<PermanentLibraryPanelProps> = ({
  tracks,
  customFolders,
  activeTrackId,
  isPlaying,
  importing,
  importStatus,
  onSelectTrack,
  onCreateFolder,
  onImportFiles,
  onImportFolderWithSubfolders,
  onLinkDirectoryPicker,
  onDeleteTrack,
  onClearFolder,
  accentButtonClass,
}) => {
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [newFolderInput, setNewFolderInput] = useState('');
  const [activeImportFolder, setActiveImportFolder] = useState(
    customFolders[0] || 'Minha Pasta Permanente'
  );
  const [dragActive, setDragActive] = useState(false);

  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const folders = useMemo(() => {
    const map = new Map<string, number>();
    for (const name of customFolders) {
      map.set(name, 0);
    }
    for (const t of tracks) {
      map.set(t.folderName, (map.get(t.folderName) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [tracks, customFolders]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (selectedFolder !== 'all' && t.folderName !== selectedFolder) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.folderName.toLowerCase().includes(q)
      );
    });
  }, [tracks, selectedFolder, search]);

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderInput.trim();
    if (!clean) return;
    onCreateFolder(clean);
    setActiveImportFolder(clean);
    setSelectedFolder(clean);
    setNewFolderInput('');
  };

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    fromFolder: boolean
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (fromFolder) {
      await onImportFolderWithSubfolders(files);
      const firstRel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
      if (firstRel && firstRel.includes('/')) {
        const rootName = firstRel.split('/')[0];
        setActiveImportFolder(rootName);
        setSelectedFolder(rootName);
      }
    } else {
      const target =
        selectedFolder !== 'all'
          ? selectedFolder
          : activeImportFolder || 'Minha Pasta Permanente';
      await onImportFiles(files, target);
      setSelectedFolder(target);
    }
    e.target.value = '';
  };

  const readDroppedEntries = async (
    entry: FileSystemEntry,
    parentFolder: string,
    buckets: Map<string, File[]>
  ): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => {
        (entry as FileSystemFileEntry).file(resolve, reject);
      });
      const list = buckets.get(parentFolder) ?? [];
      list.push(file);
      buckets.set(parentFolder, list);
    } else if (entry.isDirectory) {
      const dirReader = (entry as FileSystemDirectoryEntry).createReader();
      const entries = await new Promise<FileSystemEntry[]>((resolve) => {
        const all: FileSystemEntry[] = [];
        const readBatch = () => {
          dirReader.readEntries((batch) => {
            if (!batch.length) resolve(all);
            else {
              all.push(...batch);
              readBatch();
            }
          }, () => resolve(all));
        };
        readBatch();
      });
      for (const child of entries) {
        await readDroppedEntries(child, entry.name, buckets);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const items = e.dataTransfer.items;
    if (items && items.length > 0 && typeof items[0].webkitGetAsEntry === 'function') {
      const buckets = new Map<string, File[]>();
      const entries: FileSystemEntry[] = [];
      for (const item of Array.from(items)) {
        const entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      }
      const fallbackFolder =
        selectedFolder !== 'all'
          ? selectedFolder
          : activeImportFolder || 'Minha Pasta Permanente';
      for (const entry of entries) {
        await readDroppedEntries(entry, fallbackFolder, buckets);
      }
      for (const [folderName, files] of buckets.entries()) {
        if (files.length > 0) {
          onCreateFolder(folderName);
          await onImportFiles(files, folderName);
          setSelectedFolder(folderName);
        }
      }
      return;
    }
    if (e.dataTransfer.files?.length) {
      await onImportFiles(e.dataTransfer.files, activeImportFolder || 'Minha Pasta Permanente');
    }
  };

  const effectiveTargetFolder =
    selectedFolder !== 'all' ? selectedFolder : activeImportFolder;

  return (
    <div
      className="flex flex-col gap-3"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Hidden native inputs for mobile & desktop audio/folder selection */}
      <input
        ref={filesInputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        multiple
        onChange={(e) => void handleFilesSelected(e, false)}
        className="hidden"
        aria-label="Selecionar músicas do celular"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => void handleFilesSelected(e, true)}
        className="hidden"
        aria-label="Selecionar pasta completa de músicas do celular"
      />

      {/* Permanent Mobile & Desktop Folder Manager */}
      <div
        className={`rounded-lg border p-2.5 flex flex-col gap-2.5 transition-colors ${
          dragActive
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-white/10 bg-white/[0.03]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-slate-400" />
            Pastas de Músicas do Celular
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-400">
            {tracks.length} {tracks.length === 1 ? 'faixa' : 'faixas'}
          </span>
        </div>

        {/* Create new named folder */}
        <form onSubmit={handleCreateFolderSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label="Criar nova pasta permanente"
            value={newFolderInput}
            onChange={(e) => setNewFolderInput(e.target.value)}
            placeholder="Nova pasta (ex: Treino, MP3 Celular)..."
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newFolderInput.trim()}
            data-vu-band="2"
            className="vu-btn-border min-h-[36px] shrink-0 rounded-lg border bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-40 whitespace-nowrap"
          >
            Criar Pasta
          </button>
        </form>

        {/* Active destination folder selector */}
        <div className="flex items-center gap-2">
          <label
            htmlFor="target-folder-select"
            className="text-[11px] text-slate-400 whitespace-nowrap shrink-0"
          >
            Salvar em:
          </label>
          <select
            id="target-folder-select"
            value={effectiveTargetFolder}
            onChange={(e) => {
              setActiveImportFolder(e.target.value);
              setSelectedFolder(e.target.value);
            }}
            className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#05070b] px-2.5 py-1 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {folders.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name} ({f.count})
              </option>
            ))}
          </select>
        </div>

        {/* Action buttons: works on Android/iOS (multi-select from phone folders) + native Folder Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={importing}
            data-vu-band="1"
            data-vu-active="true"
            onClick={() => filesInputRef.current?.click()}
            className={`vu-btn-border min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${accentButtonClass}`}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            {importing ? 'Salvando...' : 'Músicas do Celular'}
          </button>

          <button
            type="button"
            disabled={importing}
            data-vu-band="6"
            onClick={() => {
              const supportsWebkitDir =
                typeof document !== 'undefined' &&
                'webkitdirectory' in document.createElement('input');
              const fallback = () => {
                if (supportsWebkitDir) {
                  folderInputRef.current?.click();
                } else {
                  filesInputRef.current?.click();
                }
              };
              if (supportsDirectoryPicker) {
                void onLinkDirectoryPicker(fallback);
              } else {
                fallback();
              }
            }}
            className="vu-btn-border min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg border bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
            Importar Pasta Completa
          </button>
        </div>

        <p className="text-[11px] leading-snug text-slate-400">
          No celular, toque em &quot;Músicas do Celular&quot;, abra a pasta desejada no aparelho e selecione todas as músicas; ou use &quot;Importar Pasta Inteira&quot;. Tudo fica salvo permanentemente.
        </p>

        {importStatus && <p className="text-[11px] text-cyan-300">{importStatus}</p>}
      </div>

      {/* Folder Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
        <button
          type="button"
          data-vu-band="0"
          data-vu-active={selectedFolder === 'all' ? 'true' : 'false'}
          onClick={() => setSelectedFolder('all')}
          className={`vu-btn-border min-h-[34px] shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
            selectedFolder === 'all'
              ? accentButtonClass
              : 'bg-white/5 text-slate-300 hover:text-white'
          }`}
        >
          Todas ({tracks.length})
        </button>
        {folders.map((f, idx) => (
          <button
            key={f.name}
            type="button"
            data-vu-band={String((idx + 2) % 10)}
            data-vu-active={selectedFolder === f.name ? 'true' : 'false'}
            onClick={() => {
              setSelectedFolder(f.name);
              setActiveImportFolder(f.name);
            }}
            className={`vu-btn-border min-h-[34px] shrink-0 flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
              selectedFolder === f.name
                ? accentButtonClass
                : 'bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            {selectedFolder === f.name ? (
              <FolderOpen className="h-3 w-3" />
            ) : (
              <Folder className="h-3 w-3" />
            )}
            {f.name} ({f.count})
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar música ou artista..."
            className="w-full rounded-lg border border-white/10 bg-black/40 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        {selectedFolder !== 'all' && (
          <button
            type="button"
            onClick={() => {
              onClearFolder(selectedFolder);
              setSelectedFolder('all');
            }}
            className="min-h-[34px] rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap"
          >
            Remover Pasta
          </button>
        )}
      </div>

      {/* Track List */}
      <div
        data-testid="permanent-track-list"
        className="max-h-[250px] overflow-y-auto divide-y divide-white/5 rounded-lg border border-white/10 bg-black/30"
      >
        {filteredTracks.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-400">
            <p>
              {selectedFolder === 'all'
                ? 'Sua biblioteca está vazia. Adicione músicas ou pastas do celular.'
                : `Nenhuma música na pasta "${selectedFolder}" ainda.`}
            </p>
            <button
              type="button"
              onClick={() => filesInputRef.current?.click()}
              className={`mt-2.5 min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${accentButtonClass}`}
            >
              <Plus className="h-3.5 w-3.5" />
              {selectedFolder === 'all'
                ? 'Adicionar músicas do celular'
                : `Adicionar músicas em "${selectedFolder}"`}
            </button>
          </div>
        ) : (
          filteredTracks.map((track) => {
            const active = track.id === activeTrackId;
            return (
              <div
                key={track.id}
                className={`flex items-center gap-2.5 px-2.5 py-2 transition-colors ${
                  active ? 'bg-white/12' : 'hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(track)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-white/10 bg-slate-900 flex items-center justify-center">
                    {track.coverUrl ? (
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music2 className="h-4 w-4 text-slate-400" />
                    )}
                    {active && isPlaying && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/55">
                        <Play className="h-3.5 w-3.5 fill-white text-white" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-medium ${
                        active ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {track.artist} · {track.folderName}
                    </p>
                  </div>

                  <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                    {formatDuration(track.duration)}
                  </span>
                </button>

                {track.sourceType !== 'builtin' && (
                  <button
                    type="button"
                    aria-label={`Remover ${track.title}`}
                    onClick={() => onDeleteTrack(track.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
