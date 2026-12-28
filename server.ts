import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_ITEMS = 20;
const MAX_NAME_LENGTH = 60;
const MAX_TTS_LENGTH = 400;

const TEXT_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const FALLBACK_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const TTS_VOICE = 'Kore';
const PCM_SAMPLE_RATE = 24000;


// ---- Observabilidade: logs estruturados, contadores e eventos recentes ----
const APP_VERSION = '0.4.1';
const startedAt = new Date().toISOString();
const counters: Record<string, number> = {};
const recentEvents: Array<Record<string, unknown>> = [];
function observe(event: string, data: Record<string, unknown> = {}) {
  counters[event] = (counters[event] ?? 0) + 1;
  const entry = { ts: new Date().toISOString(), event, ...data };
  recentEvents.push(entry);
  if (recentEvents.length > 100) recentEvents.shift();
  console.log(JSON.stringify(entry));
}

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

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  message?: unknown;
  history?: unknown;
  preferences?: unknown;
}

interface SynthesizedAudio {
  audioBase64: string;
  audioMimeType: 'audio/wav';
}

const TONE_INSTRUCTIONS: Record<ResponseTone, string> = {
  amigavel: 'Use um tom caloroso, claro, acessível e prestativo.',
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
    'Você é o assistente integrado ao aplicativo PWA "Hello World".',
    'Responda sempre em português brasileiro (pt-BR), com vocabulário e construções do Brasil: use você, celular, aplicativo; nunca use português de Portugal (nada de telemóvel, utilizador, ecrã, fixe).',
    TONE_INSTRUCTIONS[tone],
    'Responda de forma concisa, no máximo 3 frases curtas, para a voz chegar rápido. Mantenha as respostas em texto simples e bem estruturado, fáceis de ler e ouvir no celular. Você responde também em áudio, então fale como quem conversa.',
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
    .map((entry) => `${entry.role === 'user' ? 'Utilizador' : 'Assistente'}: ${entry.content}`)
    .join('\n\n');
  return `Histórico recente da conversa:\n${transcript}\n\nNova mensagem do utilizador: ${message}`;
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
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // PCM format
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

// Pool de modelos TTS: cada um tem cota gratuita própria (10/dia).
// Modelo que estoura cota é marcado e pulado nas próximas chamadas.
const TTS_POOL = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
];
const exhaustedTtsModels = new Set<string>();

async function synthesizeWithModel(model: string, spokenText: string): Promise<SynthesizedAudio | null> {
  if (!audioAi) return null;
  if (model.startsWith('gemini-2.5')) {
    const r = await audioAi.models.generateContent({
      model,
      contents: `Fale exatamente o texto a seguir, em português brasileiro, com sotaque brasileiro natural: ${spokenText}`,
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: TTS_VOICE } } },
      },
    });
    const inline = r.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
    if (inline?.data) {
      return { audioBase64: ensureWavBase64(inline.data, parseSampleRateFromMime(inline.mimeType)), audioMimeType: 'audio/wav' };
    }
    return null;
  }
  const interaction = await audioAi.interactions.create({
    model,
    input: [{ type: 'text', text: spokenText, annotations: [{ type: 'speech_metadata', style: 'Voz feminina natural e clara em português brasileiro, com sotaque brasileiro, lendo exatamente o texto fornecido.' }] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ language: 'pt-BR', voice: TTS_VOICE }] },
    store: false,
  });
  const audio = interaction.output_audio;
  if (audio?.data) {
    return { audioBase64: ensureWavBase64(audio.data, parseSampleRateFromMime(audio.mime_type)), audioMimeType: 'audio/wav' };
  }
  return null;
}

async function synthesizeSpeech(replyText: string): Promise<SynthesizedAudio | null> {
  if (!audioAi) return null;
  const spokenText = truncateForSpeech(replyText, MAX_TTS_LENGTH);
  if (!spokenText) return null;
  for (const model of TTS_POOL) {
    if (exhaustedTtsModels.has(model)) continue;
    try {
      const audio = await synthesizeWithModel(model, spokenText);
      if (audio) { observe('tts_model_ok', { model }); return audio; }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('429') || msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota')) {
        exhaustedTtsModels.add(model);
        observe('tts_model_exhausted', { model, error: msg.slice(0, 200) });
      } else {
        observe('tts_model_failed', { model, error: msg.slice(0, 200) });
      }
    }
  }
  return null;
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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // CORS: o PWA pode estar instalado a partir da Vercel/GitHub Pages
  // e chamar este backend no Render.
  app.use('/api', (req: Request, res: Response, next) => {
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
    res.json({ ok: true, configured: Boolean(serverApiKey), version: APP_VERSION, startedAt });
  });

  app.get('/api/observability', (_req: Request, res: Response) => {
    res.json({ version: APP_VERSION, startedAt, counters, recentEvents: recentEvents.slice(-50) });
  });

  app.post('/api/client-error', (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    observe('client_error', {
      kind: sanitizeText(b.kind, 60), message: sanitizeText(b.message, 300),
      origin: sanitizeText(b.origin, 120), version: sanitizeText(b.version, 20),
    });
    res.status(204).end();
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const t0 = Date.now();
    observe('chat_request', { origin: req.headers.origin ?? null });
    const body = (req.body ?? {}) as ChatRequestBody;
    const message = sanitizeText(body.message, MAX_MESSAGE_LENGTH);

    if (!message) {
      res.status(400).json({
        error: 'Escreva uma mensagem antes de enviar.',
        code: 'EMPTY_MESSAGE',
      });
      return;
    }

    if (!ai) {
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
        res.status(502).json({
          error: 'O assistente não devolveu texto nesta resposta. Tente reformular a pergunta.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      observe('chat_ok', { ms: Date.now() - t0, replyChars: reply.length });
      res.json({ reply, audioPending: true });
    } catch (error) {
      const status = extractErrorStatus(error);
      observe('chat_error', { ms: Date.now() - t0, status, error: error instanceof Error ? error.message.slice(0,300) : String(error).slice(0,300) });
      if (status === 429) {
        res.status(429).json({
          error: 'Limite de pedidos atingido temporariamente. Aguarde alguns instantes e tente novamente.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      if (status === 401 || status === 403 || status === 400) {
        res.status(502).json({
          error: 'Não foi possível autenticar o pedido junto do serviço de IA. Verifique a configuração do servidor.',
          code: 'UPSTREAM_AUTH_ERROR',
        });
        return;
      }
      res.status(502).json({
        error: 'Ocorreu um erro ao comunicar com o serviço de IA. Tente novamente em breve.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const t0 = Date.now();
    const text = sanitizeText((req.body ?? {}).text, MAX_TTS_LENGTH);
    if (!text) { res.status(400).json({ error: 'Texto vazio.', code: 'EMPTY_TEXT' }); return; }
    const audio = await synthesizeSpeech(text);
    if (!audio) {
      observe('tts_failed', { ms: Date.now() - t0, chars: text.length });
      res.status(502).json({ error: 'Áudio indisponível agora.', code: 'TTS_UNAVAILABLE' });
      return;
    }
    observe('tts_ok', { ms: Date.now() - t0, chars: text.length });
    res.json({ audioBase64: audio.audioBase64, audioMimeType: audio.audioMimeType });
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
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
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
    console.log(`Hello World server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
