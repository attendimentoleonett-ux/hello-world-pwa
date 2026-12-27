import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_ENDPOINT } from '../lib/config';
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

export function useChatMemory() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [backend, setBackend] = useState<StorageBackend>('indexeddb');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const noticeTimeoutRef = useRef<number | null>(null);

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
    };
  }, []);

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

        let payload: { reply?: unknown; error?: unknown } | null = null;
        try {
          payload = (await response.json()) as { reply?: unknown; error?: unknown };
        } catch {
          payload = null;
        }

        if (!response.ok) {
          const serverError =
            payload && typeof payload.error === 'string' && payload.error.trim()
              ? payload.error
              : `O endpoint de IA devolveu um erro (${response.status}).`;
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

        const assistantMessage: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: replyText,
          createdAt: Date.now(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
        await saveMessage(assistantMessage);
      } catch {
        setError(getFriendlyNetworkError());
        setLastFailedPrompt(promptText);
      } finally {
        setIsSending(false);
      }
    },
    [preferences.tone, preferences.userName]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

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
    [isSending, messages, requestReply]
  );

  const retryLastMessage = useCallback(async () => {
    if (!lastFailedPrompt || isSending) return;
    const historyWithoutLastUser =
      messages.length > 0 && messages[messages.length - 1].role === 'user'
        ? messages.slice(0, -1)
        : messages;
    await requestReply(lastFailedPrompt, historyWithoutLastUser);
  }, [isSending, lastFailedPrompt, messages, requestReply]);

  const clearMemory = useCallback(async () => {
    await clearAllMemory();
    setMessages([]);
    setPreferences({ ...DEFAULT_PREFERENCES });
    setError(null);
    setLastFailedPrompt(null);
    showNotice('Memória local limpa com sucesso.');
  }, [showNotice]);

  return {
    messages,
    preferences,
    backend,
    isLoaded,
    isSending,
    error,
    statusNotice,
    lastFailedPrompt,
    sendMessage,
    retryLastMessage,
    updatePreferences,
    clearMemory,
  };
}
