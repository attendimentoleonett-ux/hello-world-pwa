import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackRate } from '../components/VoiceMessagePlayer';
import { AI_ENDPOINT, TTS_ENDPOINT } from '../lib/config';
import {
  clearAllMemory,
  DEFAULT_PREFERENCES,
  loadMemory,
  saveMessage,
  savePreferences,
  type ChatMessage,
  type ResponseTone,
  type StorageBackend,
  type UserPreferences,
} from '../lib/memoryStore';
import { reportClientError } from '../lib/observability';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
]);

const SPEED_CYCLE: PlaybackRate[] = [1, 1.5, 2];

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getFriendlyNetworkError(): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'Você está sem conexão com a internet. A conversa salva continua disponível, mas é preciso estar online para receber novas respostas da IA.';
  }
  return `Não foi possível conectar ao endpoint de IA (${AI_ENDPOINT}). Verifique se o servidor está ativo e tente novamente.`;
}

function createAudioBlobUrl(base64Data: string, mimeType: string): string | null {
  if (!ALLOWED_AUDIO_MIMES.has(mimeType)) return null;
  try {
    const binaryString = window.atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i += 1) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function useChatMemory() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [backend, setBackend] = useState<StorageBackend>('indexeddb');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const [activeAudioMessageId, setActiveAudioMessageId] = useState<string | null>(null);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [audioLoadingMessageId, setAudioLoadingMessageId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);

  const noticeTimeoutRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const activeRunIdRef = useRef(0);
  const playbackRateRef = useRef<PlaybackRate>(1);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onpause = null;
      audioRef.current.onplay = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setActiveAudioMessageId(null);
    setPlayingMessageId(null);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const loadAudioElement = useCallback(
    (message: ChatMessage): HTMLAudioElement | null => {
      if (!message.audioBase64 || !message.audioMimeType) return null;

      stopAudio();

      const blobUrl = createAudioBlobUrl(message.audioBase64, message.audioMimeType);
      if (!blobUrl) return null;

      const audio = new Audio(blobUrl);
      audio.playbackRate = playbackRateRef.current;
      audioRef.current = audio;
      audioUrlRef.current = blobUrl;
      setActiveAudioMessageId(message.id);
      setCurrentTime(0);
      setDuration(0);

      audio.onloadedmetadata = () => {
        if (audioRef.current === audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };

      audio.ontimeupdate = () => {
        if (audioRef.current === audio) {
          setCurrentTime(audio.currentTime);
        }
      };

      audio.onplay = () => {
        if (audioRef.current === audio) {
          setPlayingMessageId(message.id);
        }
      };

      audio.onpause = () => {
        if (audioRef.current === audio) {
          setPlayingMessageId(null);
        }
      };

      audio.onended = () => {
        if (audioRef.current === audio) {
          setPlayingMessageId(null);
          setCurrentTime(0);
          audio.currentTime = 0;
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          stopAudio();
        }
      };

      return audio;
    },
    [stopAudio]
  );

  const playAudio = useCallback(
    async (message: ChatMessage, options?: { autoPlay?: boolean }) => {
      if (!message.audioBase64 || !message.audioMimeType) return;

      // Toggle pause/resume if the same message is already loaded (unless forced autoPlay)
      if (!options?.autoPlay && activeAudioMessageId === message.id && audioRef.current) {
        if (playingMessageId === message.id) {
          audioRef.current.pause();
          return;
        }
        try {
          audioRef.current.playbackRate = playbackRateRef.current;
          await audioRef.current.play();
        } catch {
          setPlayingMessageId(null);
        }
        return;
      }

      const audio = loadAudioElement(message);
      if (!audio) return;

      try {
        await audio.play();
      } catch {
        // Autoplay pode ser bloqueado pelo navegador; o player permanece pronto
        if (audioRef.current === audio) {
          setPlayingMessageId(null);
        }
      }
    },
    [activeAudioMessageId, loadAudioElement, playingMessageId]
  );

  const seekAudio = useCallback(
    (message: ChatMessage, timeSeconds: number) => {
      const clamped = Math.max(0, timeSeconds);
      if (activeAudioMessageId !== message.id || !audioRef.current) {
        const audio = loadAudioElement(message);
        if (!audio) return;
        audio.currentTime = clamped;
        setCurrentTime(clamped);
        return;
      }
      audioRef.current.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [activeAudioMessageId, loadAudioElement]
  );

  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRate((prev) => {
      const idx = SPEED_CYCLE.indexOf(prev);
      return SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    });
  }, []);

  const showNotice = useCallback((text: string) => {
    setStatusNotice(text);
    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setStatusNotice(null);
    }, 3500);
  }, []);

  useEffect(() => {
    let active = true;
    loadMemory().then((data) => {
      if (!active) return;
      setMessages(data.messages);
      setPreferences(data.preferences);
      setBackend(data.backend);
      setIsLoaded(true);
    });
    return () => {
      active = false;
      activeRunIdRef.current += 1;
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
      stopAudio();
    };
  }, [stopAudio]);

  const updatePreferences = useCallback(
    async (partial: { userName?: string; tone?: ResponseTone }) => {
      const next: UserPreferences = {
        ...preferences,
        ...partial,
        updatedAt: Date.now(),
      };
      setPreferences(next);
      await savePreferences(next);
    },
    [preferences]
  );

  const fetchAudioInBackground = useCallback(
    async (assistantMessage: ChatMessage, runId: number) => {
      setAudioLoadingMessageId(assistantMessage.id);
      try {
        const ttsResponse = await fetch(TTS_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: assistantMessage.content.slice(0, 400) }),
        });

        if (!ttsResponse.ok) {
          reportClientError({
            message: `Erro HTTP ${ttsResponse.status} ao gerar áudio TTS`,
            source: 'tts_fetch',
            context: 'tts_http_error',
            status: ttsResponse.status,
          });
          return;
        }

        const payload = (await ttsResponse.json()) as {
          audioBase64?: unknown;
          audioMimeType?: unknown;
        };

        if (activeRunIdRef.current !== runId) return;

        const audioBase64 =
          typeof payload.audioBase64 === 'string' && payload.audioBase64.trim()
            ? payload.audioBase64.trim()
            : undefined;
        const rawMime =
          typeof payload.audioMimeType === 'string'
            ? payload.audioMimeType.trim().toLowerCase()
            : undefined;
        const audioMimeType =
          audioBase64 && rawMime && ALLOWED_AUDIO_MIMES.has(rawMime)
            ? rawMime
            : undefined;

        if (!audioBase64 || !audioMimeType) return;

        const updatedMessage: ChatMessage = {
          ...assistantMessage,
          audioBase64,
          audioMimeType,
        };

        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMessage.id ? updatedMessage : m))
        );
        await saveMessage(updatedMessage);

        if (activeRunIdRef.current === runId) {
          void playAudio(updatedMessage, { autoPlay: true });
        }
      } catch (err) {
        reportClientError({
          message: err instanceof Error ? err.message : 'Falha de rede ao chamar /api/tts',
          source: 'tts_fetch',
          context: 'tts_network_error',
        });
      } finally {
        setAudioLoadingMessageId((current) =>
          current === assistantMessage.id ? null : current
        );
      }
    },
    [playAudio]
  );

  const requestReply = useCallback(
    async (promptText: string, historyForRequest: ChatMessage[]) => {
      const runId = activeRunIdRef.current + 1;
      activeRunIdRef.current = runId;

      setIsSending(true);
      setError(null);
      setLastFailedPrompt(null);

      try {
        const response = await fetch(AI_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: promptText,
            history: historyForRequest.slice(-16).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            preferences: {
              userName: preferences.userName.trim(),
              tone: preferences.tone,
            },
          }),
        });

        let payload: {
          reply?: unknown;
          error?: unknown;
          audioPending?: unknown;
          audioBase64?: unknown;
          audioMimeType?: unknown;
        } | null = null;
        try {
          payload = (await response.json()) as {
            reply?: unknown;
            error?: unknown;
            audioPending?: unknown;
            audioBase64?: unknown;
            audioMimeType?: unknown;
          };
        } catch {
          payload = null;
        }

        if (!response.ok) {
          const serverError =
            payload && typeof payload.error === 'string' && payload.error.trim()
              ? payload.error
              : `O endpoint de IA retornou um erro (${response.status}).`;
          reportClientError({
            message: serverError,
            source: 'chat_fetch',
            context: 'chat_http_error',
            status: response.status,
          });
          setError(serverError);
          setLastFailedPrompt(promptText);
          return;
        }

        const replyText =
          payload && typeof payload.reply === 'string' ? payload.reply.trim() : '';

        if (!replyText) {
          reportClientError({
            message: 'Resposta vazia recebida de /api/chat',
            source: 'chat_fetch',
            context: 'chat_empty_reply',
            status: response.status,
          });
          setError('A resposta recebida do servidor estava vazia. Tente novamente.');
          setLastFailedPrompt(promptText);
          return;
        }

        const inlineAudioBase64 =
          payload && typeof payload.audioBase64 === 'string' && payload.audioBase64.trim()
            ? payload.audioBase64.trim()
            : undefined;
        const inlineRawMime =
          payload && typeof payload.audioMimeType === 'string'
            ? payload.audioMimeType.trim().toLowerCase()
            : undefined;
        const inlineAudioMime =
          inlineAudioBase64 && inlineRawMime && ALLOWED_AUDIO_MIMES.has(inlineRawMime)
            ? inlineRawMime
            : undefined;

        const assistantMessage: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: replyText,
          createdAt: Date.now(),
          ...(inlineAudioBase64 && inlineAudioMime
            ? { audioBase64: inlineAudioBase64, audioMimeType: inlineAudioMime }
            : {}),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        await saveMessage(assistantMessage);

        if (inlineAudioBase64 && inlineAudioMime) {
          void playAudio(assistantMessage, { autoPlay: true });
        } else if (payload?.audioPending === true) {
          void fetchAudioInBackground(assistantMessage, runId);
        }
      } catch (err) {
        reportClientError({
          message: err instanceof Error ? err.message : 'Falha de rede ao chamar /api/chat',
          source: 'chat_fetch',
          context: 'chat_network_error',
        });
        setError(getFriendlyNetworkError());
        setLastFailedPrompt(promptText);
      } finally {
        setIsSending(false);
      }
    },
    [fetchAudioInBackground, playAudio, preferences.tone, preferences.userName]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      stopAudio();

      const userMessage: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
      };

      const priorHistory = messages;
      setMessages((prev) => [...prev, userMessage]);
      await saveMessage(userMessage);
      await requestReply(trimmed, priorHistory);
    },
    [isSending, messages, requestReply, stopAudio]
  );

  const retryLastMessage = useCallback(async () => {
    if (!lastFailedPrompt || isSending) return;
    stopAudio();
    const historyWithoutLastUser =
      messages.length > 0 && messages[messages.length - 1].role === 'user'
        ? messages.slice(0, -1)
        : messages;
    await requestReply(lastFailedPrompt, historyWithoutLastUser);
  }, [isSending, lastFailedPrompt, messages, requestReply, stopAudio]);

  const clearMemory = useCallback(async () => {
    activeRunIdRef.current += 1;
    stopAudio();
    setAudioLoadingMessageId(null);
    await clearAllMemory();
    setMessages([]);
    setPreferences({ ...DEFAULT_PREFERENCES });
    setError(null);
    setLastFailedPrompt(null);
    showNotice('Memória local limpa com sucesso.');
  }, [showNotice, stopAudio]);

  return {
    messages,
    preferences,
    backend,
    isLoaded,
    isSending,
    error,
    statusNotice,
    lastFailedPrompt,
    activeAudioMessageId,
    playingMessageId,
    audioLoadingMessageId,
    currentTime,
    duration,
    playbackRate,
    sendMessage,
    retryLastMessage,
    updatePreferences,
    clearMemory,
    playAudio,
    seekAudio,
    cyclePlaybackRate,
    stopAudio,
  };
}
