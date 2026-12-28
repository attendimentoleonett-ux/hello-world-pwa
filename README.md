# Hello World (PWA com IA, voz TTS pt-BR e player de áudio) — v0.6.0

Aplicativo **Hello World** em português brasileiro (`pt-BR`) construído como uma **Progressive Web App (PWA)** instalável, com experiência de conversa por voz estilo WhatsApp/Muse, síntese de voz TTS em pool com fallback automático, memória persistente local em IndexedDB, observabilidade estruturada, testes Playwright e pipeline CI no GitHub Actions.

- **Versão atual**: `v0.6.0` (ver [`CHANGELOG.md`](./CHANGELOG.md))

## Principais recursos

- **PWA instalável e offline**: manifesto `manifest.webmanifest` em modo `standalone` (`lang: "pt-BR"`), ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags `theme-color`, convite de instalação e service worker via `vite-plugin-pwa` (com `/api/*` em modo `NetworkOnly`).
- **Experiência de voz estilo WhatsApp/Muse (v0.5.0)**:
  - **Indicador de geração de voz**: enquanto `/api/tts` gera o áudio em segundo plano, a bolha do assistente exibe ondas sonoras pulsantes com **"Gerando voz…"** (respeitando `prefers-reduced-motion`).
  - **Player de áudio integrado**: quando há áudio, o player vira o elemento principal da bolha, com botão play/pause, barra de progresso clicável/ajustável por teclado (seek), tempo atual/total e botão de velocidade alternando **`1x → 1.5x → 2x`**.
  - **Transcrição recolhível**: o texto da resposta fica recolhido por padrão atrás do botão **"Ver texto" / "Ocultar texto"**; se o TTS falhar, o texto aparece normalmente.
- **Baixa latência (chat e TTS desacoplados)**: `POST /api/chat` responde imediatamente com `{ reply, audioPending: true }` (no máximo 3 frases curtas). O frontend busca o áudio em segundo plano via `POST /api/tts { text }` (até 400 caracteres) e reproduz automaticamente ao chegar.
- **Pool resiliente de TTS (`pt-BR`, voz `Kore`)**: tenta em ordem `gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`, `gemini-3.1-flash-tts-preview` (Interactions API) e `gemini-2.5-flash-preview-tts` (`generateContent`). Modelos com erro `429`/cota são marcados como esgotados e pulados automaticamente.
- **Origens estáticas e CORS**: em hospedagens estáticas (`*.vercel.app`, `*.github.io`), o frontend chama `https://hello-world-pwa.onrender.com/api/chat` (e rotas irmãs `/api/tts` e `/api/client-error`). O servidor libera CORS em `/api/*`.
- **Observabilidade estruturada**: logs JSON (`chat_request`, `chat_ok`, `chat_error`, `tts_ok`, `tts_failed`, `tts_model_ok`, `tts_model_exhausted`, `tts_model_failed`, `client_error`), além de `GET /api/observability`, `GET /api/health` (`version` e `startedAt`) e `POST /api/client-error`.
- **Acessibilidade, performance e segurança (v0.6.0)**: skip link **"Ir para a conversa"**, gestão completa de foco no modal de instalação (focus trap, `Escape` e retorno do foco), alvos de toque `>= 44px`, placeholders com contraste cheio, foco visível consistente, aquecimento silencioso de `/api/health` (**"Acordando o servidor…"** após `3s`) e `vercel.json` com cache imutável em `/assets/*` e CSP.
- **Memória local persistente (IndexedDB)**: salva nome do usuário, tom das respostas, histórico e áudios entre visitas (mantidos tocáveis no player após recarregar), com fallback seguro para `localStorage` e botão **Limpar memória** com confirmação inline.
- **Segurança**: `GEMINI_API_KEY` lida exclusivamente no servidor; nenhuma chave é exposta ao frontend.

## Endpoints da API

- `GET /api/health` → `{ ok, configured, version, startedAt }`
- `GET /api/observability` → `{ version, startedAt, uptimeMs, counters, exhaustedTtsModels, recentEvents }`
- `POST /api/chat` → `{ message, history?, preferences? }` → `{ reply, audioPending: true }`
- `POST /api/tts` → `{ text }` → `{ audioBase64, audioMimeType: "audio/wav", model }`
- `POST /api/client-error` → `{ message, source?, stack?, context?, status?, url? }` → `{ ok: true }`

## Executar localmente

```bash
npm install
npm run dev
```

O servidor local inicia em `http://localhost:3000` (Express + Vite com correção de `SendBeforeConnectError` / HMR WebSocket desativado em modo middleware).

## Testes (Playwright)

```bash
npx playwright install --with-deps chromium
npm test                 # Suite completa (E2E + regressão)
npm run test:e2e         # Fluxos E2E (carregamento, memória local, indicador "Gerando voz…", player e transcrição)
npm run test:regression  # Regressão (v0.6.0, pt-BR, acessibilidade, manifesto, SW, APIs de observabilidade e responsividade)
```

Os testes compilam o app (`npm run build`), sobem o servidor em produção na porta `4173` e simulam `/api/chat` e `/api/tts` via Playwright — **sem exigir chave de API nem serviços pagos**.

## Variáveis de ambiente e publicação

- `GEMINI_API_KEY`: **somente no servidor** (em **Settings > Secrets** no AI Studio ou nas variáveis de ambiente do Render/Node.js).
- `VITE_AI_ENDPOINT` (opcional): sobrescreve o endpoint `/api/chat` (ver `.env.example`).
- Para CI no GitHub, o workflow `.github/workflows/ci.yml` executa `npm run lint`, `npm run build` e `npm test` em `push` e `pull_request`.

## Para agentes e mantenedores

Se você (pessoa ou agente) está assumindo o repositório, comece pelos guias curtos abaixo:

- [`AGENTS.md`](./AGENTS.md) — arquitetura, como rodar/testar, endpoints, diagnóstico por `/api/observability`, regras obrigatórias, armadilhas conhecidas e mapa do código.
- [`docs/DECISOES.md`](./docs/DECISOES.md) — histórico de erros encontrados, causa raiz, correção e evidência por versão (`v0.2.0` a `v0.6.0`).
- [`CHANGELOG.md`](./CHANGELOG.md) — histórico semântico de versões e mudanças.

### Ambientes e links

- **Backend API (Render)**: <https://hello-world-pwa.onrender.com> (health: `/api/health`, observabilidade: `/api/observability`)
- **Frontend (Vercel)**: configure/substitua aqui pela URL pública `https://<seu-projeto>.vercel.app`
- **Espelho estático (GitHub Pages)**: configure/substitua aqui pela URL `https://<seu-usuario>.github.io/<seu-repo>/`
- **Repositório (GitHub)**: configure/substitua aqui pela URL `https://github.com/<seu-usuario>/<seu-repo>`
