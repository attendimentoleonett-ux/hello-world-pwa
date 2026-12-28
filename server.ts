import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.6.0';
  } catch {
    return '0.6.0';
  }
}

const APP_VERSION = readAppVersion();
const STARTED_AT = new Date().toISOString();
const STARTED_AT_MS = Date.now();

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_ITEMS = 20;
const MAX_NAME_LENGTH = 60;
const MAX_TTS_LENGTH = 400;
const MAX_OBSERVABILITY_EVENTS = 100;

const TEXT_MODEL = 'gemini-3.5-flash-lite';
const INTERACTIONS_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
] as const;
const FALLBACK_CONTENT_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const TTS_VOICE = 'Kore';
const TTS_LANGUAGE = 'pt-BR';
const PCM_SAMPLE_RATE = 24000;

const serverApiKey = process.env.GEMINI_API_KEY?.trim();

// Shared text client (server-side only)
const ai = serverApiKey
  ? new GoogleGenAI({
      apiKey: serverApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Dedicated module-scope client for TTS (requires v1beta)
const audioAi = serverApiKey
  ? new GoogleGenAI({
      apiKey: serverApiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

type ResponseTone = 'amigavel' | 'direto' | 'criativo';

type ObservabilityEventName =
  | 'chat_request'
  | 'chat_ok'
  | 'chat_error'
  | 'tts_ok'
  | 'tts_failed'
  | 'tts_model_ok'
  | 'tts_model_exhausted'
  | 'tts_model_failed'
  | 'client_error';

interface ObservabilityEvent {
  ts: string;
  event: ObservabilityEventName;
  [key: string]: unknown;
}

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  message?: unknown;
  history?: unknown;
  preferences?: unknown;
}

interface TtsRequestBody {
  text?: unknown;
}

interface ClientErrorBody {
  message?: unknown;
  source?: unknown;
  stack?: unknown;
  context?: unknown;
  status?: unknown;
  url?: unknown;
}

interface SynthesizedAudio {
  audioBase64: string;
  audioMimeType: 'audio/wav';
  model: string;
}

const counters: Record<ObservabilityEventName, number> = {
  chat_request: 0,
  chat_ok: 0,
  chat_error: 0,
  tts_ok: 0,
  tts_failed: 0,
  tts_model_ok: 0,
  tts_model_exhausted: 0,
  tts_model_failed: 0,
  client_error: 0,
};

const recentEvents: ObservabilityEvent[] = [];
const exhaustedTtsModels = new Set<string>();

function recordEvent(event: ObservabilityEventName, details: Record<string, unknown> = {}): void {
  counters[event] = (counters[event] ?? 0) + 1;
  const entry: ObservabilityEvent = {
    ts: new Date().toISOString(),
    event,
    ...details,
  };
  recentEvents.push(entry);
  if (recentEvents.length > MAX_OBSERVABILITY_EVENTS) {
    recentEvents.shift();
  }
  console.log(JSON.stringify(entry));
}

const TONE_INSTRUCTIONS: Record<ResponseTone, string> = {
  amigavel: 'Use um tom caloroso, claro, acolhedor e prestativo.',
  direto: 'Use um tom objetivo, conciso e direto ao ponto, sem rodeios.',
  criativo: 'Use um tom imaginativo, expressivo e inspirador, mantendo a clareza.',
};

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function parseHistory(raw: unknown): HistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const valid: HistoryMessage[] = [];
  for (const item of raw.slice(-MAX_HISTORY_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = sanitizeText((item as { content?: unknown }).content, MAX_MESSAGE_LENGTH);
    if ((role === 'user' || role === 'assistant') && content.length > 0) {
      valid.push({ role, content });
    }
  }
  return valid;
}

function parsePreferences(raw: unknown): { userName: string; tone: ResponseTone } {
  if (!raw || typeof raw !== 'object') {
    return { userName: '', tone: 'amigavel' };
  }
  const userName = sanitizeText((raw as { userName?: unknown }).userName, MAX_NAME_LENGTH);
  const rawTone = (raw as { tone?: unknown }).tone;
  const tone: ResponseTone =
    rawTone === 'direto' || rawTone === 'criativo' || rawTone === 'amigavel'
      ? rawTone
      : 'amigavel';
  return { userName, tone };
}

function buildSystemInstruction(userName: string, tone: ResponseTone): string {
  const parts = [
    'Você é o assistente integrado no aplicativo PWA "Hello World".',
    'Responda sempre em português brasileiro (pt-BR) natural, usando termos como você, celular, aplicativo e tela inicial.',
    'Responda em no máximo 3 frases curtas.',
    TONE_INSTRUCTIONS[tone],
    'Mantenha as respostas em texto simples, fáceis de ler e ouvir no celular.',
  ];
  if (userName) {
    parts.push(`O nome do usuário é "${userName}". Use-o de forma natural quando fizer sentido.`);
  }
  return parts.join(' ');
}

function buildInput(message: string, history: HistoryMessage[]): string {
  if (history.length === 0) {
    return message;
  }
  const transcript = history
    .map((entry) => `${entry.role === 'user' ? 'Usuário' : 'Assistente'}: ${entry.content}`)
    .join('\n\n');
  return `Histórico recente da conversa:\n${transcript}\n\nNova mensagem do usuário: ${message}`;
}

function truncateForSpeech(text: string, maxLength = MAX_TTS_LENGTH): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  const slice = cleaned.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice).trim();
}

function pcmToWavBuffer(
  pcmBuffer: Buffer,
  sampleRate = PCM_SAMPLE_RATE,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function ensureWavBase64(base64Data: string, sampleRate = PCM_SAMPLE_RATE): string {
  const rawBuffer = Buffer.from(base64Data, 'base64');
  if (
    rawBuffer.length >= 12 &&
    rawBuffer.toString('ascii', 0, 4) === 'RIFF' &&
    rawBuffer.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return base64Data;
  }
  return pcmToWavBuffer(rawBuffer, sampleRate, 1, 16).toString('base64');
}

function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return PCM_SAMPLE_RATE;
  const match = mimeType.match(/rate=(\d+)/i);
  if (!match) return PCM_SAMPLE_RATE;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 48000
    ? parsed
    : PCM_SAMPLE_RATE;
}

function extractErrorStatus(error: unknown): number {
  if (error && typeof error === 'object') {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 600) {
      return status;
    }
  }
  return 502;
}

function isQuotaExhaustedError(error: unknown): boolean {
  const status = extractErrorStatus(error);
  if (status === 429) return true;
  if (error instanceof Error) {
    return /429|RESOURCE_EXHAUSTED|quota/i.test(error.message);
  }
  return false;
}

async function synthesizeSpeechPool(rawText: string): Promise<SynthesizedAudio | null> {
  if (!audioAi) return null;
  const spokenText = truncateForSpeech(rawText, MAX_TTS_LENGTH);
  if (!spokenText) return null;

  for (const model of INTERACTIONS_TTS_MODELS) {
    if (exhaustedTtsModels.has(model)) continue;
    const modelStart = Date.now();
    try {
      const ttsInteraction = await audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text: spokenText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Voz natural com sotaque brasileiro (pt-BR), clara e acolhedora, falando exatamente o texto fornecido.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: TTS_LANGUAGE,
              voice: TTS_VOICE,
            },
          ],
        },
        store: false,
      });

      const audio = ttsInteraction.output_audio;
      if (audio?.data) {
        const sampleRate = parseSampleRateFromMime(audio.mime_type);
        const audioBase64 = ensureWavBase64(audio.data, sampleRate);
        recordEvent('tts_model_ok', { model, durationMs: Date.now() - modelStart, chars: spokenText.length });
        recordEvent('tts_ok', { model, durationMs: Date.now() - modelStart, chars: spokenText.length });
        return { audioBase64, audioMimeType: 'audio/wav', model };
      }

      recordEvent('tts_model_failed', { model, reason: 'empty_audio', durationMs: Date.now() - modelStart });
    } catch (error) {
      const durationMs = Date.now() - modelStart;
      if (isQuotaExhaustedError(error)) {
        exhaustedTtsModels.add(model);
        recordEvent('tts_model_exhausted', { model, status: 429, durationMs });
      } else {
        recordEvent('tts_model_failed', {
          model,
          status: extractErrorStatus(error),
          durationMs,
          reason: error instanceof Error ? error.message.slice(0, 180) : 'unknown_error',
        });
      }
    }
  }

  if (!exhaustedTtsModels.has(FALLBACK_CONTENT_TTS_MODEL)) {
    const modelStart = Date.now();
    try {
      const fallbackResponse = await audioAi.models.generateContent({
        model: FALLBACK_CONTENT_TTS_MODEL,
        contents: `Fale exatamente o texto a seguir em português brasileiro com sotaque brasileiro natural: ${spokenText}`,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: TTS_VOICE },
            },
          },
        },
      });

      const inlineAudio = fallbackResponse.candidates?.[0]?.content?.parts?.find(
        (part) => part.inlineData?.data
      )?.inlineData;

      if (inlineAudio?.data) {
        const sampleRate = parseSampleRateFromMime(inlineAudio.mimeType);
        const audioBase64 = ensureWavBase64(inlineAudio.data, sampleRate);
        recordEvent('tts_model_ok', {
          model: FALLBACK_CONTENT_TTS_MODEL,
          durationMs: Date.now() - modelStart,
          chars: spokenText.length,
        });
        recordEvent('tts_ok', {
          model: FALLBACK_CONTENT_TTS_MODEL,
          durationMs: Date.now() - modelStart,
          chars: spokenText.length,
        });
        return { audioBase64, audioMimeType: 'audio/wav', model: FALLBACK_CONTENT_TTS_MODEL };
      }

      recordEvent('tts_model_failed', {
        model: FALLBACK_CONTENT_TTS_MODEL,
        reason: 'empty_audio',
        durationMs: Date.now() - modelStart,
      });
    } catch (error) {
      const durationMs = Date.now() - modelStart;
      if (isQuotaExhaustedError(error)) {
        exhaustedTtsModels.add(FALLBACK_CONTENT_TTS_MODEL);
        recordEvent('tts_model_exhausted', {
          model: FALLBACK_CONTENT_TTS_MODEL,
          status: 429,
          durationMs,
        });
      } else {
        recordEvent('tts_model_failed', {
          model: FALLBACK_CONTENT_TTS_MODEL,
          status: extractErrorStatus(error),
          durationMs,
          reason: error instanceof Error ? error.message.slice(0, 180) : 'unknown_error',
        });
      }
    }
  }

  recordEvent('tts_failed', {
    chars: spokenText.length,
    exhaustedModels: Array.from(exhaustedTtsModels),
  });
  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // CORS enabled for /api so static frontends (Vercel / GitHub Pages) can call Render API
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(serverApiKey),
      version: APP_VERSION,
      startedAt: STARTED_AT,
    });
  });

  app.get('/api/observability', (_req: Request, res: Response) => {
    res.json({
      version: APP_VERSION,
      startedAt: STARTED_AT,
      uptimeMs: Date.now() - STARTED_AT_MS,
      counters: { ...counters },
      exhaustedTtsModels: Array.from(exhaustedTtsModels),
      recentEvents: [...recentEvents].reverse(),
    });
  });

  app.post('/api/client-error', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as ClientErrorBody;
    const message = sanitizeText(body.message, 500) || 'Erro não especificado no cliente';
    const source = sanitizeText(body.source, 160) || undefined;
    const context = sanitizeText(body.context, 80) || undefined;
    const url = sanitizeText(body.url, 240) || undefined;
    const stack = sanitizeText(body.stack, 400) || undefined;
    const status = typeof body.status === 'number' ? body.status : undefined;

    recordEvent('client_error', {
      message,
      ...(source ? { source } : {}),
      ...(context ? { context } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(url ? { url } : {}),
      ...(stack ? { stack } : {}),
    });

    res.json({ ok: true });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const requestStart = Date.now();
    const body = (req.body ?? {}) as ChatRequestBody;
    const message = sanitizeText(body.message, MAX_MESSAGE_LENGTH);

    recordEvent('chat_request', { messageLength: message.length });

    if (!message) {
      recordEvent('chat_error', { code: 'EMPTY_MESSAGE', status: 400, durationMs: Date.now() - requestStart });
      res.status(400).json({
        error: 'Escreva uma mensagem antes de enviar.',
        code: 'EMPTY_MESSAGE',
      });
      return;
    }

    if (!ai) {
      recordEvent('chat_error', { code: 'MISSING_API_KEY', status: 503, durationMs: Date.now() - requestStart });
      res.status(503).json({
        error: 'O endpoint de IA ainda não está configurado com GEMINI_API_KEY no servidor.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const history = parseHistory(body.history);
    const { userName, tone } = parsePreferences(body.preferences);

    try {
      const interaction = await ai.interactions.create({
        model: TEXT_MODEL,
        input: buildInput(message, history),
        system_instruction: buildSystemInstruction(userName, tone),
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        recordEvent('chat_error', { code: 'EMPTY_RESPONSE', status: 502, durationMs: Date.now() - requestStart });
        res.status(502).json({
          error: 'O assistente não devolveu texto nesta resposta. Tente reformular a pergunta.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      recordEvent('chat_ok', {
        model: TEXT_MODEL,
        durationMs: Date.now() - requestStart,
        replyLength: reply.length,
        tone,
      });

      res.json({
        reply,
        audioPending: true,
      });
    } catch (error) {
      const status = extractErrorStatus(error);
      if (status === 429) {
        recordEvent('chat_error', { code: 'RATE_LIMITED', status: 429, durationMs: Date.now() - requestStart });
        res.status(429).json({
          error: 'Limite de solicitações atingido temporariamente. Aguarde alguns instantes e tente novamente.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      if (status === 401 || status === 403 || status === 400) {
        recordEvent('chat_error', { code: 'UPSTREAM_AUTH_ERROR', status, durationMs: Date.now() - requestStart });
        res.status(502).json({
          error: 'Não foi possível autenticar a solicitação junto ao serviço de IA. Verifique a configuração do servidor.',
          code: 'UPSTREAM_AUTH_ERROR',
        });
        return;
      }
      recordEvent('chat_error', {
        code: 'UPSTREAM_ERROR',
        status,
        durationMs: Date.now() - requestStart,
        reason: error instanceof Error ? error.message.slice(0, 180) : 'unknown_error',
      });
      res.status(502).json({
        error: 'Ocorreu um erro ao comunicar com o serviço de IA. Tente novamente em breve.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as TtsRequestBody;
    const text = sanitizeText(body.text, MAX_TTS_LENGTH);

    if (!text) {
      res.status(400).json({
        error: 'Informe o texto para sintetizar áudio.',
        code: 'EMPTY_TEXT',
      });
      return;
    }

    if (!audioAi) {
      recordEvent('tts_failed', { reason: 'missing_api_key', chars: text.length });
      res.status(503).json({
        error: 'Serviço de áudio indisponível: GEMINI_API_KEY não configurada no servidor.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const audio = await synthesizeSpeechPool(text);
    if (!audio) {
      res.status(502).json({
        error: 'Não foi possível gerar o áudio no momento.',
        code: 'TTS_FAILED',
      });
      return;
    }

    res.json({
      audioBase64: audio.audioBase64,
      audioMimeType: audio.audioMimeType,
      model: audio.model,
    });
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          )
          .replace(
            'wsTransport.send(data);',
            '/* no-op when HMR WebSocket is disabled */'
          );
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript').send(code);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('*', (_req: Request, res: Response) => {
      res.status(503).send('Build de produção ainda não encontrado. Execute npm run build.');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'server_started', version: APP_VERSION, host: HOST, port: PORT }));
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
