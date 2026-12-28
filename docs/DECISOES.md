# Registro de decisões e incidentes (`docs/DECISOES.md`)

Histórico técnico organizado por versão no formato **erro encontrado → causa raiz → correção → evidência**.

---

## v0.2.0 — 404 em origem estática ao chamar `/api/chat`

- **Erro encontrado**: ao abrir o app publicado em hospedagem estática (Vercel / GitHub Pages), o envio de mensagem retornava HTTP `404` em `/api/chat`.
- **Causa raiz**: o frontend usava apenas o caminho relativo `/api/chat`, inexistente em hosts que servem apenas arquivos estáticos (`dist/`) sem backend Express.
- **Correção**: criado `src/lib/config.ts` detectando `*.vercel.app` e `*.github.io` para redirecionar automaticamente `/api/chat` (e rotas irmãs `/api/tts` e `/api/client-error`) para `https://hello-world-pwa.onrender.com`, mantendo `VITE_AI_ENDPOINT` como override opcional e liberando CORS em `/api/*` no `server.ts`.
- **Evidência**: `src/lib/config.ts` (`isStaticHost()` e `RENDER_API_BASE`), middleware CORS em `server.ts` (`app.use('/api', ...)`), e regra Workbox `NetworkOnly` para `https://hello-world-pwa.onrender.com/api/.*` em `vite.config.ts`.

---

## v0.2.2 — Voz sintetizada em português europeu (pt-PT) em vez de brasileiro (pt-BR)

- **Erro encontrado**: o áudio gerado pelo TTS saía com sotaque de Portugal (`pt-PT`) e parte da interface ainda usava vocabulário europeu (*utilizador*, *telemóvel*, *ecrã inicial*).
- **Causa raiz**: a configuração de fala não explicitava `language: 'pt-BR'` nem instrução de sotaque brasileiro, e o prompt de sistema/UI não travava o padrão `pt-BR`.
- **Correção**: definida constante `TTS_LANGUAGE = 'pt-BR'` em `speech_config` e `style` explícito de sotaque brasileiro na chamada Interactions API (e no prompt do fallback `generateContent`), além de localizar o prompt de sistema e toda a interface para `pt-BR` (*você*, *celular*, *aplicativo*, *tela inicial*, *mensagens salvas*, *Falando…*, *Conectado à internet*).
- **Evidência**: `TTS_LANGUAGE = 'pt-BR'` e `buildSystemInstruction` em `server.ts`; `lang="pt-BR"` em `index.html` e `vite.config.ts`; validações de textos `pt-BR` em `tests/e2e/app.spec.ts` e `tests/regression/pwa-and-layout.spec.ts`.

---

## v0.3.0 — Ausência de observabilidade em produção

- **Erro encontrado**: quando ocorriam falhas de chat, TTS ou erros no navegador do usuário, não havia visão clara de qual etapa falhou, qual modelo foi usado ou qual versão estava rodando no Render.
- **Causa raiz**: o servidor não registrava eventos estruturados nem expunha endpoints de diagnóstico, e o frontend não reportava erros globais nem falhas HTTP de IA/TTS.
- **Correção**: adicionados logs JSON estruturados em `server.ts` (`chat_request`, `chat_ok`, `chat_error`, `tts_ok`, `tts_failed`, `tts_model_ok`, `tts_model_exhausted`, `tts_model_failed`, `client_error`), endpoints `GET /api/observability`, `GET /api/health` (com `version` e `startedAt`) e `POST /api/client-error`, e módulo cliente `src/lib/observability.ts` conectado em `src/main.tsx` (`window.error`, `unhandledrejection` e erros HTTP).
- **Evidência**: `recordEvent` e rotas em `server.ts`, teste de regressão `endpoints /api/health, /api/observability e /api/client-error respondem corretamente` em `tests/regression/pwa-and-layout.spec.ts`, e resposta ao vivo de `/api/health`.

---

## v0.4.0 — Latência alta de 12–24s na resposta do chat

- **Erro encontrado**: o usuário aguardava entre **12 e 24 segundos** para ver qualquer texto na tela após enviar uma mensagem.
- **Causa raiz**: `POST /api/chat` bloqueava a resposta HTTP até terminar sequencialmente a geração de texto **e** a síntese de áudio TTS, somada a respostas longas (até 800 caracteres para TTS).
- **Correção**: fluxo desacoplado em duas etapas — `POST /api/chat` responde imediatamente com `{ reply, audioPending: true }` (texto limitado a no máximo **3 frases curtas**), enquanto o frontend exibe a resposta e solicita `POST /api/tts { text }` (truncado em **400 caracteres**) em segundo plano, tocando automaticamente ao chegar.
- **Evidência**: rota `POST /api/chat` retornando `audioPending: true` e rota dedicada `POST /api/tts` em `server.ts`; `MAX_TTS_LENGTH = 400`; fluxo E2E com `page.route('**/api/tts')` atrasado em `tests/e2e/app.spec.ts`.

---

## v0.4.1 — Cota TTS 10/dia estourada (HTTP 429) e fallback de 36,8s

- **Erro encontrado**: o modelo principal de TTS esgotou a cota gratuita diária (10 requisições/dia, HTTP `429`), gerando falhas repetidas e picos de até **36,8s** ao insistir no modelo esgotado antes de cair no fallback.
- **Causa raiz**: o servidor chamava apenas um modelo TTS principal e não guardava em memória quais modelos já haviam devolvido `429`/`RESOURCE_EXHAUSTED`, desperdiçando tempo e tentativas a cada nova mensagem.
- **Correção**: criado pool sequencial de 4 modelos em `synthesizeSpeechPool` (`gemini-3.8-flash-lite-tts` → `gemini-3.8-flash-tts` → `gemini-3.1-flash-tts-preview` via Interactions API + fallback `gemini-2.5-flash-preview-tts` via `generateContent`), com conjunto `exhaustedTtsModels` que marca modelos com `429`/cota e os pula imediatamente nas requisições seguintes, registrando `tts_model_exhausted`.
- **Evidência**: `INTERACTIONS_TTS_MODELS`, `isQuotaExhaustedError`, `exhaustedTtsModels` e exposição da lista em `GET /api/observability` (`server.ts`).

---

## v0.5.0 — Experiência de voz: player estilo WhatsApp/Muse e feedback de geração

- **Erro encontrado**: com o TTS desacoplado, havia um intervalo silencioso entre o texto aparecer e o áudio ficar pronto, e o áudio finalizado era apresentado apenas como um botão simples abaixo do texto longo.
- **Causa raiz**: faltava estado visual específico para carregamento de áudio por mensagem e um player dedicado com controle de progresso, velocidade e transcrição opcional.
- **Correção**: criado `src/components/VoiceMessagePlayer.tsx` com indicador animado **`Gerando voz…`** (`.hw-wave-bar`, respeitando `prefers-reduced-motion`) enquanto `audioLoadingMessageId` estiver ativo, player estilo WhatsApp (play/pause, seek via `<input type="range">` operável por teclado, tempo atual/total em `tabular-nums`, velocidade `1x → 1.5x → 2x`) e transcrição recolhida por padrão (**Ver texto** / **Ocultar texto**), mantendo texto visível normalmente em falha de TTS. Controle de áudio centralizado em `src/hooks/useChatMemory.ts`.
- **Evidência**: `src/components/VoiceMessagePlayer.tsx`, `src/index.css` (`@keyframes hw-wave`), e teste E2E `mostra "Gerando voz…" durante /api/tts e exibe player estilo WhatsApp com velocidade e transcrição recolhível` em `tests/e2e/app.spec.ts`.

---

## v0.5.1 — Continuidade e documentação para agentes

- **Decisão**: padronizar onboarding de agentes e histórico de incidentes sem alterar comportamento funcional.
- **Ações**: criação de `AGENTS.md` e `docs/DECISOES.md`, separação das entradas `0.2.1` e `0.2.2` no `CHANGELOG.md`, seção **Para agentes e mantenedores** no `README.md` e alinhamento da versão `0.5.1`.
- **Evidência**: `package.json`, rodapé em `src/App.tsx`, resposta de `GET /api/health` e suite Playwright atualizada.

---

## v0.6.0 — Auditoria de acessibilidade, performance e segurança HTTP

- **Erro encontrado**: (1) `InstallModal` não prendia o foco nem o devolvia ao botão que o abriu; (2) controles do cabeçalho, preferências, sugestões, tons, retry e player de voz tinham altura inferior a `44px`; (3) links de navegação sem contorno `focus-visible` consistente; (4) placeholders dos campos de nome e mensagem com opacidade reduzida (`/60` e `/70`), reduzindo contraste; (5) ausência de skip link para a conversa; (6) partida fria do servidor gratuito no Render sem aquecimento nem feedback; (7) ausência de `vercel.json` com cache imutável para `/assets/*` e cabeçalhos de segurança/CSP.
- **Causa raiz**: foco inicial apenas em `Escape` no modal, dimensões utilitárias compactas (`min-h-[24px]`–`min-h-[40px]`), placeholders atenuados, falta de ping prévio em `/api/health` e configuração padrão de cabeçalhos na hospedagem estática.
- **Correção**:
  - `src/components/InstallModal.tsx`: foco inicial no botão fechar (título com `tabIndex={-1}`), focus trap circular (`Tab`/`Shift+Tab`), fechamento por `Escape` e retorno do foco ao gatilho original (`isConnected`).
  - `src/App.tsx`, `src/components/AIChatSection.tsx` e `src/components/VoiceMessagePlayer.tsx`: alvos `>= 44px` em todos os controles listados (play/pause `44×44`), `focus-visible` uniforme (`outline-2`, offset `2px`, `--color-accent`), skip link `"Ir para a conversa"` e `tabIndex={-1}` em `#assistente`.
  - `src/components/AIChatSection.tsx`: placeholders em `--color-ink-muted` cheio (`placeholder:opacity-100`).
  - `src/lib/config.ts` e `src/hooks/useBackendWarmup.ts`: `HEALTH_ENDPOINT` + ping silencioso em `/api/health` ao montar o app, exibindo aviso discreto `"Acordando o servidor…"` se demorar mais de `3s`, sem erro visível nem bloqueio.
  - `vercel.json`: cache imutável (`max-age=31536000, immutable`) em `/assets/(.*)` e headers `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Content-Security-Policy` compatível com Google Fonts, backend Render, áudio (`blob:`/`data:`) e service worker (`worker-src 'self' blob:`).
  - `index.html`: verificado que o link do Google Fonts já contém `&display=swap`.
- **Evidência**: `src/components/InstallModal.tsx`, `src/hooks/useBackendWarmup.ts`, `vercel.json`, novos testes Playwright em `tests/e2e/app.spec.ts` e `tests/regression/pwa-and-layout.spec.ts`, e validação de build/lint.
