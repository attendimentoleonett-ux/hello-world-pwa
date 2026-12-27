export type ResponseTone = 'amigavel' | 'direto' | 'criativo';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  audioBase64?: string;
  audioMimeType?: string;
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
]);

export interface UserPreferences {
  userName: string;
  tone: ResponseTone;
  updatedAt: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  userName: '',
  tone: 'amigavel',
  updatedAt: 0,
};

export type StorageBackend = 'indexeddb' | 'localstorage';

const DB_NAME = 'hello-world-pwa-memory';
const DB_VERSION = 1;
const MESSAGES_STORE = 'messages';
const PREFERENCES_STORE = 'preferences';
const PREFS_KEY = 'user_preferences';

const LS_MESSAGES_KEY = 'hw_pwa_messages_v1';
const LS_PREFS_KEY = 'hw_pwa_preferences_v1';

function isIndexedDBAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MESSAGES_STORE)) {
        const store = db.createObjectStore(MESSAGES_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(PREFERENCES_STORE)) {
        db.createObjectStore(PREFERENCES_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erro ao abrir IndexedDB'));
  });
}

function stripAudioForLocalStorage(messages: ChatMessage[]): ChatMessage[] {
  return messages.map(({ id, role, content, createdAt }) => ({ id, role, content, createdAt }));
}

function readLocalFallback(): { messages: ChatMessage[]; preferences: UserPreferences } {
  try {
    const rawMsgs = window.localStorage.getItem(LS_MESSAGES_KEY);
    const rawPrefs = window.localStorage.getItem(LS_PREFS_KEY);

    const parsedMsgs = rawMsgs ? (JSON.parse(rawMsgs) as unknown) : [];
    const messages = Array.isArray(parsedMsgs)
      ? parsedMsgs.filter(isValidMessage).sort((a, b) => a.createdAt - b.createdAt)
      : [];

    const parsedPrefs = rawPrefs ? (JSON.parse(rawPrefs) as unknown) : null;
    const preferences = sanitizePreferences(parsedPrefs);

    return { messages, preferences };
  } catch {
    return { messages: [], preferences: { ...DEFAULT_PREFERENCES } };
  }
}

function isValidMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const msg = value as Partial<ChatMessage>;
  const baseValid =
    typeof msg.id === 'string' &&
    (msg.role === 'user' || msg.role === 'assistant') &&
    typeof msg.content === 'string' &&
    typeof msg.createdAt === 'number';
  if (!baseValid) return false;
  if (msg.audioBase64 !== undefined && typeof msg.audioBase64 !== 'string') return false;
  if (msg.audioMimeType !== undefined) {
    if (typeof msg.audioMimeType !== 'string' || !ALLOWED_AUDIO_MIMES.has(msg.audioMimeType)) {
      return false;
    }
  }
  return true;
}

function sanitizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFERENCES };
  const obj = raw as Partial<UserPreferences>;
  const userName = typeof obj.userName === 'string' ? obj.userName.slice(0, 60) : '';
  const tone: ResponseTone =
    obj.tone === 'direto' || obj.tone === 'criativo' || obj.tone === 'amigavel'
      ? obj.tone
      : 'amigavel';
  const updatedAt = typeof obj.updatedAt === 'number' ? obj.updatedAt : 0;
  return { userName, tone, updatedAt };
}

export async function loadMemory(): Promise<{
  messages: ChatMessage[];
  preferences: UserPreferences;
  backend: StorageBackend;
}> {
  if (!isIndexedDBAvailable()) {
    return { ...readLocalFallback(), backend: 'localstorage' };
  }

  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([MESSAGES_STORE, PREFERENCES_STORE], 'readonly');
      const messagesReq = tx.objectStore(MESSAGES_STORE).getAll();
      const prefsReq = tx.objectStore(PREFERENCES_STORE).get(PREFS_KEY);

      let messages: ChatMessage[] = [];
      let preferences: UserPreferences = { ...DEFAULT_PREFERENCES };

      messagesReq.onsuccess = () => {
        const result = messagesReq.result as unknown[];
        messages = Array.isArray(result)
          ? result.filter(isValidMessage).sort((a, b) => a.createdAt - b.createdAt)
          : [];
      };

      prefsReq.onsuccess = () => {
        const record = prefsReq.result as { value?: unknown } | undefined;
        preferences = sanitizePreferences(record?.value);
      };

      tx.oncomplete = () => {
        db.close();
        resolve({ messages, preferences, backend: 'indexeddb' });
      };

      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Erro ao ler IndexedDB'));
      };
    });
  } catch {
    return { ...readLocalFallback(), backend: 'localstorage' };
  }
}

export async function saveMessage(message: ChatMessage): Promise<void> {
  if (!isIndexedDBAvailable()) {
    const current = readLocalFallback().messages;
    try {
      window.localStorage.setItem(
        LS_MESSAGES_KEY,
        JSON.stringify(stripAudioForLocalStorage([...current, message]))
      );
    } catch {
      // Storage quota full or blocked
    }
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MESSAGES_STORE, 'readwrite');
      tx.objectStore(MESSAGES_STORE).put(message);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Erro ao guardar mensagem'));
      };
    });
  } catch {
    const current = readLocalFallback().messages;
    try {
      window.localStorage.setItem(
        LS_MESSAGES_KEY,
        JSON.stringify(stripAudioForLocalStorage([...current, message]))
      );
    } catch {
      // Ignore fallback write error
    }
  }
}

export async function savePreferences(preferences: UserPreferences): Promise<void> {
  const sanitized = sanitizePreferences({ ...preferences, updatedAt: Date.now() });

  if (!isIndexedDBAvailable()) {
    try {
      window.localStorage.setItem(LS_PREFS_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore fallback write error
    }
    return;
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PREFERENCES_STORE, 'readwrite');
      tx.objectStore(PREFERENCES_STORE).put({ key: PREFS_KEY, value: sanitized });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Erro ao guardar preferências'));
      };
    });
  } catch {
    try {
      window.localStorage.setItem(LS_PREFS_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore fallback write error
    }
  }
}

export async function clearAllMemory(): Promise<void> {
  try {
    window.localStorage.removeItem(LS_MESSAGES_KEY);
    window.localStorage.removeItem(LS_PREFS_KEY);
  } catch {
    // Ignore localStorage errors
  }

  if (!isIndexedDBAvailable()) return;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([MESSAGES_STORE, PREFERENCES_STORE], 'readwrite');
      tx.objectStore(MESSAGES_STORE).clear();
      tx.objectStore(PREFERENCES_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Erro ao limpar IndexedDB'));
      };
    });
  } catch {
    // Keep silent if DB clear fails in restricted context
  }
}
