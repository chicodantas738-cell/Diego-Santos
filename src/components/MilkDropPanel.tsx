import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileUp,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { MilkPresetItem, MilkPresetPack } from '../types/audio';
import { REALTIME_52K_TOTAL, exportPresetToMilkText } from '../utils/milkdrop52k';
import { createRealtime52kItem, resolveMilkPresetData } from '../utils/milkdropCatalog';

interface MilkDropPanelProps {
  builtinPresets: MilkPresetItem[];
  importedPresets: MilkPresetItem[];
  activePreset: MilkPresetItem;
  autoCycle: boolean;
  onToggleAutoCycle: () => void;
  onSelectPreset: (preset: MilkPresetItem) => void;
  onImportMilkFiles: (files: FileList) => Promise<void>;
  onDeleteImported: (id: string) => void;
  onActivateMilkDropStage: () => void;
  accentButtonClass: string;
}

export const MilkDropPanel: React.FC<MilkDropPanelProps> = ({
  builtinPresets,
  importedPresets,
  activePreset,
  autoCycle,
  onToggleAutoCycle,
  onSelectPreset,
  onImportMilkFiles,
  onDeleteImported,
  onActivateMilkDropStage,
  accentButtonClass,
}) => {
  const [sourceFilter, setSourceFilter] = useState<'builtin' | '52k' | 'imported'>('builtin');
  const [packFilter, setPackFilter] = useState<'all' | MilkPresetPack>('all');
  const [search, setSearch] = useState('');
  const [jumpNumber, setJumpNumber] = useState('1');
  const [page52k, setPage52k] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pageSize = 40;

  const filteredBuiltin = useMemo(() => {
    const q = search.trim().toLowerCase();
    return builtinPresets.filter((p) => {
      if (packFilter !== 'all' && p.pack !== packFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q);
    });
  }, [builtinPresets, packFilter, search]);

  const realtime52kSlice = useMemo(() => {
    const start = page52k * pageSize;
    const list: MilkPresetItem[] = [];
    for (let i = 0; i < pageSize; i++) {
      const idx = start + i;
      if (idx < REALTIME_52K_TOTAL) {
        list.push(createRealtime52kItem(idx));
      }
    }
    return list;
  }, [page52k]);

  const filteredImported = useMemo(() => {
    const q = search.trim().toLowerCase();
    return importedPresets.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [importedPresets, search]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImporting(true);
    setImportMsg(null);
    try {
      await onImportMilkFiles(files);
      setSourceFilter('imported');
      setImportMsg(`${files.length} preset(s) .milk importado(s) e salvo(s).`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Erro ao importar arquivo .milk.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleRandom52k = () => {
    const idx = Math.floor(Math.random() * REALTIME_52K_TOTAL);
    const item = createRealtime52kItem(idx);
    setPage52k(Math.floor(idx / pageSize));
    onSelectPreset(item);
    onActivateMilkDropStage();
  };

  const handleJump52k = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpNumber);
    if (!Number.isFinite(num)) return;
    const idx = Math.max(0, Math.min(REALTIME_52K_TOTAL - 1, Math.floor(num) - 1));
    setPage52k(Math.floor(idx / pageSize));
    onSelectPreset(createRealtime52kItem(idx));
    onActivateMilkDropStage();
  };

  const handleExportActiveMilk = () => {
    const data = resolveMilkPresetData(activePreset, builtinPresets);
    const text = exportPresetToMilkText(activePreset.name, data);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePreset.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.milk`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-vu-band="2"
          data-vu-active="true"
          onClick={onActivateMilkDropStage}
          className={`vu-btn-border min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${accentButtonClass}`}
        >
          Ativar Palco MilkDrop2
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-vu-band="5"
            data-vu-active={autoCycle ? 'true' : 'false'}
            onClick={onToggleAutoCycle}
            className={`vu-btn-border min-h-[40px] flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              autoCycle
                ? accentButtonClass
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title="Alternar presets automaticamente"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Auto
          </button>

          <button
            type="button"
            data-vu-band="8"
            onClick={handleExportActiveMilk}
            className="vu-btn-border min-h-[40px] flex items-center gap-1.5 rounded-lg border bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 whitespace-nowrap"
            title="Baixar preset atual como .milk"
          >
            <Download className="h-3.5 w-3.5" />
            .milk
          </button>
        </div>
      </div>

      {/* Import .milk from Phone or PC */}
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".milk,text/plain"
          multiple
          onChange={handleFileChange}
          className="hidden"
          aria-label="Selecionar arquivos .milk"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-200">
              Importar arquivos .milk do celular ou PC
            </p>
            <p className="text-[11px] text-slate-400">
              Conversão MilkDrop2 em tempo real salva na memória permanente.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            data-vu-band="4"
            data-vu-active="true"
            className={`vu-btn-border min-h-[40px] shrink-0 flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${accentButtonClass}`}
          >
            <FileUp className="h-3.5 w-3.5" />
            {importing ? 'Convertendo...' : 'Importar .milk'}
          </button>
        </div>
        {importMsg && <p className="mt-1.5 text-[11px] text-cyan-300">{importMsg}</p>}
      </div>

      {/* Collection Mode Tabs: Embutidos (455) | Coleção 52K Tempo Real | Importados */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-1">
        <button
          type="button"
          data-vu-band="1"
          data-vu-active={sourceFilter === 'builtin' ? 'true' : 'false'}
          onClick={() => setSourceFilter('builtin')}
          className={`vu-btn-border min-h-[36px] rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            sourceFilter === 'builtin'
              ? accentButtonClass
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Winamp ({builtinPresets.length})
        </button>
        <button
          type="button"
          data-vu-band="5"
          data-vu-active={sourceFilter === '52k' ? 'true' : 'false'}
          onClick={() => setSourceFilter('52k')}
          className={`vu-btn-border min-h-[36px] rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            sourceFilter === '52k'
              ? accentButtonClass
              : 'text-slate-300 hover:text-white'
          }`}
        >
          52K Tempo Real
        </button>
        <button
          type="button"
          data-vu-band="8"
          data-vu-active={sourceFilter === 'imported' ? 'true' : 'false'}
          onClick={() => setSourceFilter('imported')}
          className={`vu-btn-border min-h-[36px] rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            sourceFilter === 'imported'
              ? accentButtonClass
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Meus .milk ({importedPresets.length})
        </button>
      </div>

      {sourceFilter === '52k' ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <form onSubmit={handleJump52k} className="flex items-center gap-1.5">
              <label htmlFor="jump-52k" className="text-[11px] text-slate-400 whitespace-nowrap">
                Ir para #
              </label>
              <input
                id="jump-52k"
                type="number"
                min={1}
                max={REALTIME_52K_TOTAL}
                value={jumpNumber}
                onChange={(e) => setJumpNumber(e.target.value)}
                className="w-20 rounded-md border border-white/15 bg-black/50 px-2 py-1 text-xs font-mono-tabular text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="rounded-md border border-white/10 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15"
              >
                Gerar
              </button>
            </form>

            <button
              type="button"
              onClick={handleRandom52k}
              className={`min-h-[36px] flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${accentButtonClass}`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              Aleatório 52K
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
            <span>
              {(page52k * pageSize + 1).toLocaleString('pt-BR')} –{' '}
              {Math.min(REALTIME_52K_TOTAL, (page52k + 1) * pageSize).toLocaleString('pt-BR')} de{' '}
              {REALTIME_52K_TOTAL.toLocaleString('pt-BR')}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page52k === 0}
                onClick={() => setPage52k((p) => Math.max(0, p - 1))}
                className="rounded border border-white/10 px-2 py-0.5 text-slate-200 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={(page52k + 1) * pageSize >= REALTIME_52K_TOTAL}
                onClick={() => setPage52k((p) => p + 1)}
                className="rounded border border-white/10 px-2 py-0.5 text-slate-200 disabled:opacity-40"
              >
                Próximo
              </button>
            </div>
          </div>

          <div className="max-h-[260px] overflow-y-auto divide-y divide-white/5 rounded-lg border border-white/10 bg-black/30">
            {realtime52kSlice.map((item) => {
              const isSelected = activePreset.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(item);
                    onActivateMilkDropStage();
                  }}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <span className="truncate font-mono-tabular">{item.name}</span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Search + Pack filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar preset MilkDrop2..."
                className="w-full rounded-lg border border-white/10 bg-black/40 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
            {sourceFilter === 'builtin' && (
              <select
                aria-label="Filtrar pacote de presets"
                value={packFilter}
                onChange={(e) => setPackFilter(e.target.value as 'all' | MilkPresetPack)}
                className="rounded-lg border border-white/10 bg-[#0b0f17] px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
              >
                <option value="all">Todos</option>
                <option value="base">Base (100)</option>
                <option value="extra">Extra (146)</option>
                <option value="extra2">Extra 2 (122)</option>
                <option value="md1">MD1 (87)</option>
              </select>
            )}
          </div>

          <div className="max-h-[270px] overflow-y-auto divide-y divide-white/5 rounded-lg border border-white/10 bg-black/30">
            {(sourceFilter === 'builtin' ? filteredBuiltin : filteredImported).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {sourceFilter === 'imported'
                  ? 'Nenhum arquivo .milk importado ainda. Use o botão "Importar .milk" acima para carregar presets do seu celular ou PC.'
                  : 'Nenhum preset encontrado para essa busca.'}
              </div>
            ) : (
              (sourceFilter === 'builtin' ? filteredBuiltin : filteredImported).map((item) => {
                const isSelected = activePreset.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                      isSelected ? 'bg-white/15 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPreset(item);
                        onActivateMilkDropStage();
                      }}
                      className="min-w-0 flex-1 text-left truncate"
                    >
                      {item.name}
                    </button>
                    <span className="text-[10px] text-slate-500 uppercase shrink-0">
                      {item.pack}
                    </span>
                    {item.pack === 'imported' && (
                      <button
                        type="button"
                        aria-label={`Remover preset ${item.name}`}
                        onClick={() => onDeleteImported(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
};
