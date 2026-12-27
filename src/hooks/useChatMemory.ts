import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_ENDPOINT } from '../lib/config';
import { reportClientError } from '../lib/observability';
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

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
]);

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getFriendlyNetworkError(): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'Está sem ligação à internet. A conversa guardada continua disponível, mas é necessário estar online para obter novas respostas da IA.';
  }
  return `Não foi possível contactar o endpoint de IA (${AI_ENDPOINT}). Verifique se o servidor está ativo e tente novamente.`;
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
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);

  const noticeTimeoutRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingMessageId(null);
  }, []);

  const playAudio = useCallback(
    async (message: ChatMessage) => {
      if (!message.audioBase64 || !message.audioMimeType) return;

      // Toggle off if the same message is already playing
      if (playingMessageId === message.id) {
        stopAudio();
        return;
      }

      stopAudio();

      const blobUrl = createAudioBlobUrl(message.audioBase64, message.audioMimeType);
      if (!blobUrl) return;

      const audio = new Audio(blobUrl);
      audioRef.current = audio;
      audioUrlRef.current = blobUrl;

      audio.onended = () => {
        if (audioRef.current === audio) {
          stopAudio();
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          stopAudio();
        }
      };

      try {
        setPlayingMessageId(message.id);
        await audio.play();
      } catch {
        // Autoplay may be blocked by browser policy; keep replay button ready
        if (audioRef.current === audio) {
          stopAudio();
        }
      }
    },
    [playingMessageId, stopAudio]
  );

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

  const requestReply = useCallback(
    async (promptText: string, historyForRequest: ChatMessage[]) => {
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
          audioBase64?: unknown;
          audioMimeType?: unknown;
        } | null = null;
        try {
          payload = (await response.json()) as {
            reply?: unknown;
            error?: unknown;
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
              : `O endpoint de IA devolveu um erro (${response.status}).`;
          reportClientError('chat_http_error', `${response.status} ${serverError}`);
          setError(serverError);
          setLastFailedPrompt(promptText);
          return;
        }

        const replyText =
          payload && typeof payload.reply === 'string' ? payload.reply.trim() : '';

        if (!replyText) {
          setError('A resposta recebida do servidor estava vazia. Tente novamente.');
          setLastFailedPrompt(promptText);
          return;
        }

        const audioBase64 =
          payload && typeof payload.audioBase64 === 'string' && payload.audioBase64.trim()
            ? payload.audioBase64.trim()
            : undefined;
        const rawMime =
          payload && typeof payload.audioMimeType === 'string'
            ? payload.audioMimeType.trim().toLowerCase()
            : undefined;
        const audioMimeType =
          audioBase64 && rawMime && ALLOWED_AUDIO_MIMES.has(rawMime)
            ? rawMime
            : undefined;

        const assistantMessage: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: replyText,
          createdAt: Date.now(),
          ...(audioBase64 && audioMimeType ? { audioBase64, audioMimeType } : {}),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        await saveMessage(assistantMessage);

        if (assistantMessage.audioBase64 && assistantMessage.audioMimeType) {
          void playAudio(assistantMessage);
        } else {
          // Áudio em segundo plano: texto já está na tela, voz chega depois.
          void (async () => {
            try {
              const ttsEndpoint = AI_ENDPOINT.replace(/\/api\/chat$/, '/api/tts');
              const r = await fetch(ttsEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: replyText }),
              });
              if (!r.ok) { reportClientError('tts_http_error', String(r.status)); return; }
              const a = (await r.json()) as { audioBase64?: string; audioMimeType?: string };
              if (!a.audioBase64) return;
              const withAudio: ChatMessage = { ...assistantMessage, audioBase64: a.audioBase64, audioMimeType: a.audioMimeType ?? 'audio/wav' };
              setMessages((prev) => prev.map((m) => (m.id === withAudio.id ? withAudio : m)));
              await saveMessage(withAudio);
              void playAudio(withAudio);
            } catch { reportClientError('tts_fetch_error', 'falha ao buscar áudio'); }
          })();
        }
      } catch {
        setError(getFriendlyNetworkError());
        setLastFailedPrompt(promptText);
      } finally {
        setIsSending(false);
      }
    },
    [playAudio, preferences.tone, preferences.userName]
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
    stopAudio();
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
    playingMessageId,
    sendMessage,
    retryLastMessage,
    updatePreferences,
    clearMemory,
    playAudio,
    stopAudio,
  };
}
