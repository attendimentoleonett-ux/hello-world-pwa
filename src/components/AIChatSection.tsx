import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ChatMessage, ResponseTone, StorageBackend, UserPreferences } from '../lib/memoryStore';
import {
  VoiceMessagePlayer,
  VoiceRecordingIndicator,
  type PlaybackRate,
} from './VoiceMessagePlayer';

interface AIChatSectionProps {
  messages: ChatMessage[];
  preferences: UserPreferences;
  backend: StorageBackend;
  isLoaded: boolean;
  isSending: boolean;
  error: string | null;
  statusNotice: string | null;
  canRetry: boolean;
  isOnline: boolean;
  isServerWakingUp?: boolean;
  activeAudioMessageId: string | null;
  playingMessageId: string | null;
  audioLoadingMessageId: string | null;
  currentTime: number;
  duration: number;
  playbackRate: PlaybackRate;
  onSendMessage: (text: string) => Promise<void>;
  onRetry: () => Promise<void>;
  onUpdatePreferences: (partial: { userName?: string; tone?: ResponseTone }) => Promise<void>;
  onClearMemory: () => Promise<void>;
  onPlayAudio: (message: ChatMessage) => Promise<void>;
  onSeekAudio: (message: ChatMessage, timeSeconds: number) => void;
  onCyclePlaybackRate: () => void;
  onStopAudio: () => void;
}

const STARTER_PROMPTS = [
  'Escreva uma saudação criativa em português',
  'O que é uma PWA em poucas palavras?',
  'Sugira 3 ideias simples para hoje',
];

const TONE_OPTIONS: { value: ResponseTone; label: string }[] = [
  { value: 'amigavel', label: 'Amigável' },
  { value: 'direto', label: 'Direto' },
  { value: 'criativo', label: 'Criativo' },
];

function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function AIChatSection({
  messages,
  preferences,
  backend,
  isLoaded,
  isSending,
  error,
  statusNotice,
  canRetry,
  isOnline,
  isServerWakingUp = false,
  activeAudioMessageId,
  playingMessageId,
  audioLoadingMessageId,
  currentTime,
  duration,
  playbackRate,
  onSendMessage,
  onRetry,
  onUpdatePreferences,
  onClearMemory,
  onPlayAudio,
  onSeekAudio,
  onCyclePlaybackRate,
  onStopAudio,
}: AIChatSectionProps) {
  const [draft, setDraft] = useState('');
  const [nameInput, setNameInput] = useState(preferences.userName);
  const [showPreferences, setShowPreferences] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hadMessagesRef = useRef(false);

  useEffect(() => {
    setNameInput(preferences.userName);
  }, [preferences.userName]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (isSending || audioLoadingMessageId || (hadMessagesRef.current && messages.length > 0)) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else if (messages.length > 0) {
      container.scrollTop = container.scrollHeight;
    }
    hadMessagesRef.current = messages.length > 0;
  }, [audioLoadingMessageId, messages.length, isSending]);

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    setDraft('');
    setConfirmClear(false);
    await onSendMessage(text);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleNameBlur = () => {
    const cleaned = nameInput.trim().slice(0, 60);
    if (cleaned !== preferences.userName) {
      void onUpdatePreferences({ userName: cleaned });
    }
  };

  const handleConfirmClear = async () => {
    setConfirmClear(false);
    setDraft('');
    setNameInput('');
    await onClearMemory();
  };

  const hasSavedData =
    messages.length > 0 ||
    preferences.userName.trim().length > 0 ||
    preferences.tone !== 'amigavel';

  const messageCountLabel =
    messages.length === 0
      ? 'Nenhuma mensagem salva'
      : messages.length === 1
        ? '1 mensagem salva'
        : `${messages.length} mensagens salvas`;

  return (
    <section
      id="assistente"
      tabIndex={-1}
      aria-labelledby="assistente-heading"
      className="mt-16 scroll-mt-24 focus:outline-none sm:mt-20"
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="assistente-heading"
            className="font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl"
          >
            Conversa com IA
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--color-ink-muted)]">
            <span>{backend === 'indexeddb' ? 'Memória local (IndexedDB)' : 'Memória local (localStorage)'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{messageCountLabel}</span>
            {preferences.userName.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span>Lembrando {preferences.userName.trim()}</span>
              </>
            )}
            {playingMessageId && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)]"
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Falando…</span>
                  <button
                    type="button"
                    onClick={onStopAudio}
                    aria-label="Parar reprodução de áudio"
                    className="ml-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md px-2 underline underline-offset-2 hover:text-[var(--color-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    Parar
                  </button>
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowPreferences((prev) => !prev);
              setConfirmClear(false);
            }}
            aria-expanded={showPreferences}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span>Preferências</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={!hasSavedData || isSending}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:border-[#b43c3c]/35 hover:text-[#9c2f2f] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Limpar memória</span>
          </button>
        </div>
      </div>

      {confirmClear && (
        <div
          role="alertdialog"
          aria-label="Confirmar limpeza de memória"
          className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#b43c3c]/25 bg-[#fdf6f6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm text-[#6b2020]">
            Apagar todo o histórico da conversa e as preferências salvas neste navegador?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-white/80 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmClear}
              className="min-h-[44px] rounded-lg bg-[#9c2f2f] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#822626] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9c2f2f]"
            >
              Apagar tudo
            </button>
          </div>
        </div>
      )}

      {isServerWakingUp && (
        <p
          role="status"
          aria-live="polite"
          className="mb-4 flex items-center gap-2 text-xs font-medium text-[var(--color-ink-muted)]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
          <span>Acordando o servidor…</span>
        </p>
      )}

      {statusNotice && (
        <p
          role="status"
          aria-live="polite"
          className="mb-4 text-sm font-medium text-[var(--color-accent)]"
        >
          {statusNotice}
        </p>
      )}

      <div className="overflow-hidden rounded-3xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
        {showPreferences && (
          <div className="border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]/55 px-5 py-4 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
              <div>
                <label
                  htmlFor="user-name-input"
                  className="block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Como você prefere ser chamado?
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="user-name-input"
                    type="text"
                    maxLength={60}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onBlur={handleNameBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleNameBlur();
                      }
                    }}
                    placeholder="Ex.: Mariana"
                    className="h-11 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] placeholder:opacity-100 focus:border-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/20"
                  />
                  <button
                    type="button"
                    onClick={handleNameBlur}
                    className="min-h-[44px] rounded-xl bg-[var(--color-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    Salvar
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Tom das respostas
                </span>
                <div
                  role="group"
                  aria-label="Tom das respostas"
                  className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--color-hairline)]/50 p-1"
                >
                  {TONE_OPTIONS.map((option) => {
                    const active = preferences.tone === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => void onUpdatePreferences({ tone: option.value })}
                        className={`min-h-[44px] rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] ${
                          active
                            ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                            : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        <div
          ref={scrollContainerRef}
          className="flex min-h-[260px] max-h-[460px] flex-col gap-4 overflow-y-auto px-5 py-6 sm:px-6"
          aria-live="polite"
          aria-label="Histórico de mensagens"
        >
          {!isLoaded ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-[var(--color-ink-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
              <span>Restaurando memória local…</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <MessageSquare
                className="mb-3 h-7 w-7 text-[var(--color-accent)]/70"
                aria-hidden="true"
              />
              <p className="font-display text-lg font-medium text-[var(--color-ink)]">
                Olá{preferences.userName.trim() ? `, ${preferences.userName.trim()}` : ''}. Como posso ajudar?
              </p>
              <p className="mt-1.5 max-w-md text-sm text-[var(--color-ink-muted)]">
                Suas mensagens de voz e preferências ficam salvas localmente neste navegador entre visitas.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void onSendMessage(prompt)}
                    disabled={isSending}
                    className="min-h-[44px] rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)]/70 px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-accent-soft)]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === 'user';
              const hasAudio = Boolean(!isUser && message.audioBase64 && message.audioMimeType);
              const isLoadingAudio = !isUser && !hasAudio && audioLoadingMessageId === message.id;
              const isActiveAudio = activeAudioMessageId === message.id;
              const isPlaying = playingMessageId === message.id;

              return (
                <div
                  key={message.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'max-w-[85%] rounded-br-md bg-[var(--color-accent)] text-white whitespace-pre-wrap sm:max-w-[75%]'
                        : 'max-w-[92%] rounded-bl-md bg-[var(--color-canvas)] text-[var(--color-ink)] sm:max-w-[80%]'
                    }`}
                  >
                    {isUser ? (
                      message.content
                    ) : isLoadingAudio ? (
                      <VoiceRecordingIndicator />
                    ) : hasAudio ? (
                      <VoiceMessagePlayer
                        message={message}
                        isActive={isActiveAudio}
                        isPlaying={isPlaying}
                        currentTime={currentTime}
                        duration={duration}
                        playbackRate={playbackRate}
                        onTogglePlay={(m) => void onPlayAudio(m)}
                        onSeek={onSeekAudio}
                        onCycleSpeed={onCyclePlaybackRate}
                      />
                    ) : (
                      <span className="whitespace-pre-wrap">{message.content}</span>
                    )}
                  </div>
                  <span className="mt-1 px-1 text-[11px] text-[var(--color-ink-muted)] tabular-nums">
                    {isUser ? preferences.userName.trim() || 'Você' : 'Assistente'} ·{' '}
                    {formatTime(message.createdAt)}
                  </span>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-2 rounded-2xl rounded-bl-md bg-[var(--color-canvas)] px-4 py-3 text-sm text-[var(--color-ink-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
                <span>Respondendo…</span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-[#b43c3c]/25 bg-[#fdf6f6] px-4 py-3 text-sm text-[#7a2323] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9c2f2f]" aria-hidden="true" />
                <span>{error}</span>
              </div>
              {canRetry && (
                <button
                  type="button"
                  onClick={() => void onRetry()}
                  disabled={isSending}
                  className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#b43c3c]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#7a2323] transition-colors hover:bg-[#f9eaea] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9c2f2f]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tentar novamente</span>
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-3 sm:px-6 sm:py-4"
        >
          <div className="flex items-end gap-2.5">
            <label htmlFor="chat-message-input" className="sr-only">
              Escreva sua mensagem
            </label>
            <textarea
              id="chat-message-input"
              rows={1}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder={
                isOnline
                  ? 'Escreva uma mensagem…'
                  : 'Sem conexão com a internet — aguarde para enviar.'
              }
              className="max-h-32 min-h-[46px] flex-1 resize-none rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)]/60 px-4 py-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] placeholder:opacity-100 focus:border-[var(--color-accent)] focus:bg-[var(--color-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!draft.trim() || isSending}
              aria-label="Enviar mensagem"
              className="flex h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[var(--color-ink-muted)]">
            Enter para enviar · Shift+Enter para nova linha · Sem login
          </p>
        </form>
      </div>
    </section>
  );
}
