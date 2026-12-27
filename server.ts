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
    'És o assistente integrado na aplicação PWA "Hello World".',
    'Responde sempre em português natural e bem escrito.',
    TONE_INSTRUCTIONS[tone],
    'Mantém as respostas em texto simples e bem estruturado, fáceis de ler num telemóvel.',
  ];
  if (userName) {
    parts.push(`O nome do utilizador é "${userName}". Usa-o de forma natural quando fizer sentido.`);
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

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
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

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as ChatRequestBody;
    const message = sanitizeText(body.message, MAX_MESSAGE_LENGTH);

    if (!message) {
      res.status(400).json({
        error: 'Escreva uma mensagem antes de enviar.',
        code: 'EMPTY_MESSAGE',
      });
      return;
    }

    const ai = createGeminiClient();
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
        model: 'gemini-helium',
        input: buildInput(message, history),
        system_instruction: buildSystemInstruction(userName, tone),
        generation_config: { thinking_level: 'minimal' },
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

      res.json({ reply });
    } catch (error) {
      const status = extractErrorStatus(error);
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
        const code = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in middleware mode */'
        );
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
