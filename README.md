# Hello World (PWA com IA, voz TTS e memória local) — v0.2.0

Aplicação **Hello World** em português construída como uma **Progressive Web App (PWA)** instalável, com conversa com IA em texto e áudio TTS através de um endpoint backend configurável, memória persistente guardada localmente no navegador, testes automatizados com Playwright e pipeline CI no GitHub Actions.

- **Versão atual**: `v0.2.0` (ver [`CHANGELOG.md`](./CHANGELOG.md))

## Funcionalidades principais

- **PWA instalável**: manifesto web (`manifest.webmanifest`) em modo `standalone`, ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags `theme-color` e convite de instalação integrado.
- **Suporte offline**: service worker registado automaticamente via `vite-plugin-pwa`, com cache dos ficheiros estáticos da aplicação e exclusão explícita de `/api/*` do cache.
- **Conversa com IA embarcada e áudio TTS**: histórico visível dentro da página, respostas geradas com `gemini-3.5-flash-lite` e sintetizadas em voz `Kore` (`gemini-3.8-flash-lite-tts`, fallback `gemini-2.5-flash-preview-tts`, até 800 caracteres). Reprodução automática ao receber a resposta, botão **Ouvir de novo** em cada resposta com áudio e indicador **A falar…** com opção **Parar**.
- **Fallback gracioso**: se a síntese de voz falhar ou atingir cota, o servidor devolve apenas `{ reply }` e o chat continua a funcionar normalmente em texto.
- **Memória local persistente (IndexedDB)**: guarda o nome do utilizador, o tom preferido das respostas, o histórico das mensagens e os áudios em IndexedDB (com fallback automático para `localStorage` sem áudio para respeitar o limite de espaço).
- **Limpeza de memória**: botão claro **Limpar memória** com confirmação dentro da página para apagar todo o histórico, áudios e preferências guardados localmente.
- **Sem login e sem chaves no frontend**: nenhuma chave de API é exposta ao navegador.

## Executar localmente

```bash
npm install
npm run dev
```

O servidor local arranca em `http://localhost:3000` (Express + Vite).

## Como correr os testes (Playwright)

Antes da primeira execução, instale o browser Chromium do Playwright:

```bash
npx playwright install --with-deps chromium
```

Comandos disponíveis:

```bash
npm test                 # Executa toda a suite Playwright (E2E + regressão)
npm run test:e2e         # Fluxos E2E (carregamento, IA com/sem áudio, memória local e limpeza)
npm run test:regression  # Regressão (versão v0.2.0, manifesto, ícones, SW e responsividade)
```

Os testes compilam automaticamente a aplicação (`npm run build`), sobem o servidor em modo de produção numa porta dedicada (`4173`) e simulam `/api/chat` localmente via Playwright, pelo que **não precisam de chave de API nem de serviços pagos**.

## Como funciona o endpoint de IA e TTS

O frontend nunca chama diretamente o Gemini nem contém chaves de API. Todos os pedidos seguem para um endpoint configurável definido em `src/lib/config.ts`:

```ts
export const AI_ENDPOINT =
  import.meta.env.VITE_AI_ENDPOINT?.trim() || '/api/chat';
```

Por omissão, o pedido é enviado para `POST /api/chat`, servido por `server.ts` (Express + `@google/genai`):

1. Gera o texto em português com `gemini-3.5-flash-lite`.
2. Limita o texto falado a 800 caracteres e tenta sintetizar voz `Kore` com `gemini-3.8-flash-lite-tts` (`apiVersion: "v1beta"`).
3. Em caso de falha, tenta o fallback `gemini-2.5-flash-preview-tts` com `responseModalities: ["AUDIO"]` e voz `Kore`.
4. Garante cabeçalho WAV (convertendo PCM 24kHz mono 16-bit para WAV no servidor quando necessário).
5. Se ambos os modelos de TTS falharem ou esgotarem a cota, devolve apenas `{ "reply": "..." }`.

### Contrato esperado pelo endpoint (`POST /api/chat`)

**Corpo enviado (JSON):**

```json
{
  "message": "Olá! O que é uma PWA?",
  "history": [
    { "role": "user", "content": "Olá!" },
    { "role": "assistant", "content": "Olá! Como posso ajudar?" }
  ],
  "preferences": {
    "userName": "Ana",
    "tone": "amigavel"
  }
}
```

**Resposta esperada com áudio (`200 OK`, JSON):**

```json
{
  "reply": "Uma PWA (Progressive Web App) é uma aplicação web que pode ser instalada...",
  "audioBase64": "UklGR...",
  "audioMimeType": "audio/wav"
}
```

**Resposta esperada em fallback sem áudio (`200 OK`, JSON):**

```json
{
  "reply": "Uma PWA (Progressive Web App) é uma aplicação web que pode ser instalada..."
}
```

## Onde configurar a chave no servidor

A chave do Gemini é lida **exclusivamente no servidor**, através da variável de ambiente `GEMINI_API_KEY`:

- **No AI Studio**: a variável é gerida no painel **Settings > Secrets** e injetada automaticamente em `process.env.GEMINI_API_KEY`.
- **Noutro servidor Node.js / Cloud Run**: defina `GEMINI_API_KEY` nas variáveis de ambiente do serviço (ou num ficheiro `.env` local que **não** deve ser enviado para o Git).

Para apontar o frontend para um backend externo diferente de `/api/chat`, defina a variável `VITE_AI_ENDPOINT` antes do build (ver `.env.example`).

## Como publicar e integrar com GitHub

1. **Verificação local antes do push**:
   ```bash
   npm run lint
   npm run build
   npm test
   ```
2. **Repositório GitHub e CI**: ao fazer `push` para `main`/`master` ou abrir um *pull request*, o workflow `.github/workflows/ci.yml` executa automaticamente a verificação de tipos (`npm run lint`), o build (`npm run build`), a instalação do Chromium e a suite Playwright (`npm test`).
3. **Publicação em produção**:
   - Num servidor Node.js externo, execute `npm run build` e inicie com `NODE_ENV=production npm start` (definindo `GEMINI_API_KEY` e, opcionalmente, `PORT` no ambiente do servidor).
   - Para atualizar a versão em futuros lançamentos, siga [Versionamento Semântico](https://semver.org/lang/pt-BR/) em `package.json`, no rodapé da interface e no `CHANGELOG.md`.
