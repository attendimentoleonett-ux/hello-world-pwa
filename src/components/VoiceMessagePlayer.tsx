import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play } from 'lucide-react';
import type { ChatMessage } from '../lib/memoryStore';

export type PlaybackRate = 1 | 1.5 | 2;

interface VoiceMessagePlayerProps {
  message: ChatMessage;
  isActive: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: PlaybackRate;
  onTogglePlay: (message: ChatMessage) => void;
  onSeek: (message: ChatMessage, timeSeconds: number) => void;
  onCycleSpeed: () => void;
}

const WAVE_BAR_HEIGHTS = [
  0.35, 0.62, 0.48, 0.88, 0.56, 0.95, 0.72, 0.44, 0.82, 0.64,
  0.98, 0.54, 0.74, 0.4, 0.86, 0.68, 0.92, 0.5, 0.78, 0.46,
  0.84, 0.6, 0.9, 0.42,
];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function estimateWavDurationFromBase64(base64Data?: string): number {
  if (!base64Data) return 0;
  try {
    const sample = window.atob(base64Data.slice(0, 64));
    if (sample.length < 44) return 0;
    const riff = sample.slice(0, 4);
    const wave = sample.slice(8, 12);
    if (riff !== 'RIFF' || wave !== 'WAVE') return 0;

    const byteRate =
      (sample.charCodeAt(28) |
        (sample.charCodeAt(29) << 8) |
        (sample.charCodeAt(30) << 16) |
        (sample.charCodeAt(31) << 24)) >>> 0;
    const dataSize =
      (sample.charCodeAt(40) |
        (sample.charCodeAt(41) << 8) |
        (sample.charCodeAt(42) << 16) |
        (sample.charCodeAt(43) << 24)) >>> 0;

    if (byteRate > 0 && dataSize > 0) {
      return dataSize / byteRate;
    }
  } catch {
    return 0;
  }
  return 0;
}

export function VoiceMessagePlayer({
  message,
  isActive,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  onTogglePlay,
  onSeek,
  onCycleSpeed,
}: VoiceMessagePlayerProps) {
  const [showTranscript, setShowTranscript] = useState(false);

  const fallbackDuration = useMemo(
    () => estimateWavDurationFromBase64(message.audioBase64),
    [message.audioBase64]
  );

  const effectiveDuration =
    isActive && Number.isFinite(duration) && duration > 0 ? duration : fallbackDuration;
  const effectiveTime = isActive ? Math.min(currentTime, effectiveDuration || currentTime) : 0;
  const progressRatio =
    effectiveDuration > 0 ? Math.min(1, Math.max(0, effectiveTime / effectiveDuration)) : 0;

  return (
    <div className="w-full min-w-[220px] max-w-[340px] sm:min-w-[280px]">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onTogglePlay(message)}
          aria-label={isPlaying ? 'Pausar áudio da resposta' : 'Reproduzir áudio da resposta'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-white shadow-sm transition-colors hover:bg-[var(--color-accent-hover)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="relative flex h-7 items-center rounded-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-accent)]">
            <div className="flex h-full w-full items-center justify-between gap-[2px]" aria-hidden="true">
              {WAVE_BAR_HEIGHTS.map((height, index) => {
                const barRatio = (index + 1) / WAVE_BAR_HEIGHTS.length;
                const filled = barRatio <= progressRatio;
                return (
                  <span
                    key={index}
                    className={`w-[3px] rounded-full transition-colors duration-100 ${
                      filled ? 'bg-[var(--color-accent)]' : 'bg-[#bcced2]'
                    }`}
                    style={{ height: `${Math.round(height * 100)}%` }}
                  />
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 1}
              step={0.05}
              value={effectiveTime}
              onChange={(e) => onSeek(message, Number(e.target.value))}
              aria-label="Progresso do áudio"
              aria-valuemin={0}
              aria-valuemax={Math.ceil(effectiveDuration)}
              aria-valuenow={Math.floor(effectiveTime)}
              aria-valuetext={`${formatDuration(effectiveTime)} de ${formatDuration(effectiveDuration)}`}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)] tabular-nums">
            <span>
              {formatDuration(effectiveTime)} / {formatDuration(effectiveDuration)}
            </span>
            <button
              type="button"
              onClick={onCycleSpeed}
              aria-label={`Velocidade de reprodução: ${playbackRate}x. Clique para alterar`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md px-2 text-xs font-semibold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              {playbackRate}x
            </button>
          </div>
        </div>
      </div>

      <div className="mt-1 border-t border-[var(--color-hairline)]/80 pt-1">
        <button
          type="button"
          onClick={() => setShowTranscript((prev) => !prev)}
          aria-expanded={showTranscript}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-1 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          <span>{showTranscript ? 'Ocultar texto' : 'Ver texto'}</span>
          {showTranscript ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>

        {showTranscript && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink)] whitespace-pre-wrap">
            {message.content}
          </p>
        )}
      </div>
    </div>
  );
}

export function VoiceRecordingIndicator() {
  const delays = [0, 120, 240, 360, 180, 90, 280];
  const heights = [10, 18, 14, 22, 16, 20, 12];

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-w-[180px] items-center gap-3 py-0.5"
    >
      <div className="flex h-6 items-center gap-[3px]" aria-hidden="true">
        {delays.map((delay, index) => (
          <span
            key={index}
            className="hw-wave-bar w-[3px] rounded-full bg-[var(--color-accent)]"
            style={{
              height: `${heights[index]}px`,
              animationDelay: `${delay}ms`,
            }}
          />
        ))}
      </div>
      <span className="text-sm font-medium text-[var(--color-ink-muted)]">
        Gerando voz…
      </span>
    </div>
  );
}
