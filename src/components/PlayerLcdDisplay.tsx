import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, Disc3, ImagePlus, Music2, Palette, X } from 'lucide-react';
import type { LcdBgModeId, RepeatMode, TrackItem } from '../types/audio';
import {
  LCD_BG_THEMES,
  formatAudioCodecLabel,
  formatDuration,
  formatLcdClockAndDate,
  formatRemainingDuration,
} from '../utils/eqLogic';

interface PlayerLcdDisplayProps {
  activeTrack?: TrackItem;
  trackIndex: number;
  totalTracks: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  eqEnabled: boolean;
  loopA: number | null;
  loopB: number | null;
  lcdBgMode: LcdBgModeId;
  lcdCustomBgColor: string;
  lcdBgImage: string | null;
  onChangeLcdBgMode: (mode: LcdBgModeId) => void;
  onChangeLcdCustomBgColor: (hex: string) => void;
  onSelectLcdBgPhoto: (file: File) => void;
  onClearLcdBgPhoto: () => void;
  accentButtonClass: string;
}

export const PlayerLcdDisplay: React.FC<PlayerLcdDisplayProps> = ({
  activeTrack,
  trackIndex,
  totalTracks,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  playbackRate,
  repeatMode,
  shuffle,
  eqEnabled,
  loopA,
  loopB,
  lcdBgMode,
  lcdCustomBgColor,
  lcdBgImage,
  onChangeLcdBgMode,
  onChangeLcdCustomBgColor,
  onSelectLcdBgPhoto,
  onClearLcdBgPhoto,
  accentButtonClass,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { timeStr, dateStr, weekdayStr } = formatLcdClockAndDate(now);
  const trackCounterText =
    totalTracks === 0 || trackIndex < 0
      ? '00 / 00'
      : `${String(trackIndex + 1).padStart(2, '0')} / ${String(totalTracks).padStart(2, '0')}`;

  const createdDate = activeTrack?.createdAt ? new Date(activeTrack.createdAt) : null;
  const addedDateStr = createdDate ? formatLcdClockAndDate(createdDate).dateStr : '--/--/----';
  const trackYear = activeTrack?.year || (createdDate ? String(createdDate.getFullYear()) : '----');
  const codec = activeTrack ? formatAudioCodecLabel(activeTrack.mimeType) : '--';
  const volPercent = muted ? 0 : Math.round(volume * 100);
  const repeatLabel = repeatMode === 'one' ? '1 FAIXA' : repeatMode === 'all' ? 'TODAS' : 'OFF';
  const abLabel =
    loopA !== null && loopB !== null
      ? `A-B ${formatDuration(loopA)}–${formatDuration(loopB)}`
      : loopA !== null
      ? `PONTO A ${formatDuration(loopA)}`
      : 'A-B OFF';

  const bgSwatches = LCD_BG_THEMES.filter((t) => t.id !== 'custom');

  return (
    <div
      data-testid="player-lcd-display"
      data-lcd-bg={lcdBgMode}
      data-has-photo={lcdBgImage ? 'true' : 'false'}
      aria-label="Visor LCD do Reprodutor"
      className="lcd-screen-surface relative overflow-hidden rounded-lg border border-white/15 p-2.5 flex flex-col gap-2"
    >
      {/* Gallery photo wallpaper with measured contrast scrim for WCAG text legibility */}
      {lcdBgImage && (
        <>
          <img
            src={lcdBgImage}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/60 to-slate-950/80 backdrop-blur-[1px]"
          />
        </>
      )}

      {!lcdBgImage && lcdBgMode === 'custom' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-slate-950/45"
        />
      )}

      {/* Hidden gallery image picker for mobile & desktop */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        aria-label="Selecionar foto da galeria para fundo do LCD"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onSelectLcdBgPhoto(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Top LCD Grid: Album & Track Info on left, Live Digital Clock, Date & Track Index on right */}
      <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Cover + Track + Album + Folder + Date/Codec */}
        <div className="flex min-w-0 sm:flex-1 items-start sm:items-center gap-2.5">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-white/15 bg-slate-950/90 flex items-center justify-center">
            {activeTrack?.coverUrl ? (
              <img
                src={activeTrack.coverUrl}
                alt={activeTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Music2 className="h-5 w-5 text-slate-400" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="truncate text-sm font-semibold text-white">
                {activeTrack?.title ?? 'Nenhuma faixa na biblioteca'}
              </h1>
            </div>
            <p className="truncate text-[11px] text-slate-200 flex items-center gap-1">
              <Disc3 className="h-3 w-3 shrink-0 lcd-accent-text" />
              <span className="truncate">
                {activeTrack
                  ? `Álbum: ${activeTrack.album || 'Single / Pasta Local'} · ${activeTrack.artist}`
                  : 'Importe músicas ou pastas do seu celular ou PC'}
              </span>
            </p>
            <p className="font-mono-tabular text-[10px] leading-normal text-slate-300/90 break-words sm:truncate">
              {activeTrack
                ? `Pasta: ${activeTrack.folderName} · Ano ${trackYear} · Adic. ${addedDateStr} · ${codec}`
                : 'Pasta: Aguardando músicas locais'}
            </p>
          </div>
        </div>

        {/* Right: Digital LCD Clock, Full Date & Track Counter */}
        <div className="flex flex-wrap sm:flex-col sm:items-end justify-between gap-x-3 gap-y-0.5 border-t border-white/10 pt-1.5 sm:border-t-0 sm:border-l sm:pl-3 sm:pt-0 shrink-0">
          <div className="flex items-center gap-2 font-mono-tabular">
            <span className="flex items-center gap-1 text-sm font-bold tracking-wider lcd-accent-text" data-testid="lcd-clock">
              <Clock className="h-3 w-3 shrink-0" />
              {timeStr}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="flex items-center gap-1 text-[11px] text-slate-100" data-testid="lcd-date">
              <Calendar className="h-3 w-3 shrink-0 text-slate-300" />
              {weekdayStr}, {dateStr}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono-tabular text-[11px]">
            <span
              data-testid="track-counter"
              aria-label={`Faixa ${trackIndex >= 0 ? trackIndex + 1 : 0} de ${totalTracks}`}
              className="font-semibold text-white"
            >
              Faixa {trackCounterText}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="text-slate-200">
              {formatDuration(currentTime)} / {formatRemainingDuration(currentTime, duration)} / {formatDuration(duration)}
            </span>
          </div>
        </div>
      </div>

      {/* Middle LCD Telemetry Status Line */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/10 pt-1.5 font-mono-tabular text-[10px] tracking-wide text-slate-200">
        <span className="flex items-center gap-1.5">
          <span className="font-semibold lcd-accent-text">
            {isPlaying ? 'REPRODUZINDO' : currentTime > 0 ? 'PAUSADO' : 'PARADO'}
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span>VEL {playbackRate.toFixed(2)}x</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span>VOL {volPercent}%</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5 text-slate-300">
          <span>EQ {eqEnabled ? 'ON' : 'OFF'}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span>REP {repeatLabel}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span>ALEAT {shuffle ? 'ON' : 'OFF'}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className={loopA !== null ? 'lcd-accent-text font-semibold' : ''}>{abLabel}</span>
        </span>
      </div>

      {/* Bottom LCD Background Customizer: Color Swatches + Custom Color + Gallery Photo */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-medium text-slate-300 whitespace-nowrap">
            <Palette className="h-3 w-3 text-slate-400" />
            Fundo LCD:
          </span>

          <div
            role="group"
            aria-label="Cores do fundo do LCD"
            className="flex items-center gap-1 rounded-md border border-white/10 bg-black/45 p-0.5"
          >
            {bgSwatches.map((bg) => {
              const selected = !lcdBgImage && lcdBgMode === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  title={bg.label}
                  aria-label={`Fundo LCD ${bg.label}`}
                  aria-pressed={selected}
                  data-lcd-swatch={bg.id}
                  onClick={() => {
                    onClearLcdBgPhoto();
                    onChangeLcdBgMode(bg.id);
                  }}
                  className={`h-4 w-4 rounded-sm border transition-transform ${
                    selected
                      ? 'scale-110 border-white ring-1 ring-white/80'
                      : 'border-white/25 opacity-85 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>

          <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
            <input
              type="color"
              aria-label="Cor personalizada do fundo do LCD"
              value={lcdCustomBgColor}
              onChange={(e) => {
                onClearLcdBgPhoto();
                onChangeLcdCustomBgColor(e.target.value);
                onChangeLcdBgMode('custom');
              }}
              className="h-5 w-6 cursor-pointer rounded border border-white/20 bg-transparent p-0"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            data-vu-band="4"
            data-vu-active={lcdBgImage ? 'true' : 'false'}
            className={`vu-btn-border min-h-[26px] flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
              lcdBgImage
                ? accentButtonClass
                : 'bg-white/[0.06] text-slate-200 hover:bg-white/15'
            }`}
          >
            <ImagePlus className="h-3 w-3 shrink-0" />
            Foto da Galeria
          </button>

          {lcdBgImage && (
            <button
              type="button"
              aria-label="Remover foto do fundo do LCD"
              onClick={onClearLcdBgPhoto}
              className="min-h-[26px] flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
            >
              <X className="h-3 w-3 shrink-0" />
              Remover Foto
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
