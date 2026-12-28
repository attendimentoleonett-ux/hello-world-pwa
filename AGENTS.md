# AGENTS.md — Guia de continuidade para agentes

Documento curto para qualquer agente ou mantenedor retomar o **Hello World PWA** sem precisar reler todo o repositório.

## 1. Arquitetura e papéis

| Camada | Plataforma | Papel |
| --- | --- | --- |
| Codificação / iteração | **AI Studio** | Desenvolvimento assistido, testes de UI e geração de patches |
| Código-fonte / CI | **GitHub** | Casa oficial do repositório, PRs, releases e workflow `.github/workflows/ci.yml` |
| Frontend estático | **Vercel** (e espelho em **GitHub Pages**) | Serve o build `dist/` gerado por `npm run build` |
| Backend API | **Render** (`https://hello-world-pwa.onrender.com`) | Executa `server.ts` (Express), mantém `GEMINI_API_KEY` privada e serve `/api/*` com CORS |
| Banco (futuro) | **Supabase / Neon** | Previsto quando houver persistência compartilhada/contas além do IndexedDB local |

Atualmente a memória do usuário (nome, tom, histórico e áudios) é 100% local no navegador via **IndexedDB** (`src/lib/memoryStore.ts`), com fallback sem áudio em `localStorage`.

## 2. Como rodar e testar

```bash
npm install
npm run dev              # Servidor Express + Vite em http://localhost:3000
npm run lint             # Checagem TypeScript (tsc --noEmit)
npm run build            # Build de produção em dist/
npx playwright test --list
npx playwright install --with-deps chromium
npm test                 # Suite completa (E2E + regressão na porta 4173)
npm run test:e2e         # Apenas tests/e2e/
npm run test:regression  # Apenas tests/regression/
```

Os testes Playwright simulam `/api/chat` e `/api/tts` com `page.route` — não exigem `GEMINI_API_KEY` nem serviços pagos. Em ambientes sem Chromium instalado (ex.: sandbox do AI Studio), rode `npx playwright test --list` para validar a descoberta; a execução completa roda no GitHub Actions.

## 3. Endpoints da API (`server.ts`)

| Método e rota | Entrada | Saída |
| --- | --- | --- |
| `GET /api/health` | — | `{ ok, configured, version, startedAt }` |
| `GET /api/observability` | — | `{ version, startedAt, uptimeMs, counters, exhaustedTtsModels, recentEvents }` |
| `POST /api/chat` | `{ message, history?, preferences? }` | `{ reply, audioPending: true }` (texto `gemini-3.5-flash-lite`, máx. 3 frases curtas) |
| `POST /api/tts` | `{ text }` | `{ audioBase64, audioMimeType: "audio/wav", model }` (máx. 400 chars, voz `Kore`, `pt-BR`) |
| `POST /api/client-error` | `{ message, source?, stack?, context?, status?, url? }` | `{ ok: true }` |

A versão de `/api/health` e `/api/observability` é lida dinamicamente de `package.json`.

## 4. Observabilidade — como diagnosticar

Consulte `GET /api/observability` (em local ou em `https://hello-world-pwa.onrender.com/api/observability`) e os logs JSON no Render:

1. **Verifique `version` e `uptimeMs`**: confirma se o deploy novo subiu e se o processo reiniciou recentemente.
2. **Olhe `counters`**:
   - `chat_error > 0`: cheque `recentEvents` para ver `code` (`MISSING_API_KEY`, `RATE_LIMITED`, `UPSTREAM_AUTH_ERROR`, `UPSTREAM_ERROR`).
   - `tts_model_exhausted > 0`: algum modelo atingiu HTTP `429`/cota diária.
   - `tts_failed > 0`: todo o pool TTS falhou; o chat continua funcionando só com texto.
   - `client_error > 0`: erros de JS (`window.error`, `unhandledrejection`) ou HTTP do chat/TTS reportados pelo frontend (`src/lib/observability.ts`).
3. **Olhe `exhaustedTtsModels`**: lista em memória dos modelos temporariamente pulados até o próximo restart.
4. **Olhe `recentEvents`**: até 100 eventos mais recentes (mais novo primeiro), com `durationMs`, `model`, `status`, `chars` e `reason`.

## 5. Regras obrigatórias

- **Idioma sempre `pt-BR`**: UI, prompts, voz (`language: 'pt-BR'`, voz `Kore`, sotaque brasileiro), testes, docs e mensagens de erro. Use termos naturais (*você*, *celular*, *aplicativo*, *tela inicial*).
- **Chave só no servidor**: `GEMINI_API_KEY` existe apenas em `server.ts` (`process.env`). Nunca importar `@google/genai` nem ler chaves dentro de `src/`.
- **Disciplina de versão**: toda versão altera `package.json`, rodapé (`src/App.tsx`), `CHANGELOG.md` (datado), release no GitHub e testes Playwright (`tests/e2e/` e `tests/regression/`).
- **Pool TTS e cotas**: ordem fixa `gemini-3.8-flash-lite-tts` → `gemini-3.8-flash-tts` → `gemini-3.1-flash-tts-preview` (Interactions API, `v1beta`) → `gemini-2.5-flash-preview-tts` (`generateContent`). Ao receber `429`/cota, marque o modelo em `exhaustedTtsModels` e pule nas chamadas seguintes.
- **Documentação viva**: qualquer bug relevante ou mudança de arquitetura deve entrar em `docs/DECISOES.md`.

## 6. Armadilhas conhecidas

- **Origem estática chama o Render**: em `*.vercel.app` e `*.github.io`, `/api/*` relativo retorna `404`. `src/lib/config.ts` redireciona automaticamente para `https://hello-world-pwa.onrender.com/api/*` (ou `VITE_AI_ENDPOINT`). CORS está liberado em `/api/*` no `server.ts`.
- **Vite 8 + `esbuild ^0.28`**: versões mais antigas/incompatíveis de `esbuild` podem conflitar com Vite 8 em upgrades; mantenha a matriz de dependências testada (hoje o repo fixa `esbuild: ^0.25.0` com `vite: ^8.3.0`). Antes de atualizar `esbuild` para `^0.28`, valide `npm run build` e `npm test`.
- **HMR desativado em middleware (`server.ts`)**: Vite 8 ainda injeta `SendBeforeConnectError` em `/@vite/client`; não remova o interceptador de `/@vite/client` com `Cache-Control: no-store` em `server.ts`.
- **`start_url: '.'` no manifesto PWA**: em subpaths (como GitHub Pages `/repo/`), `start_url: '/'` aponta para a raiz do domínio e pode quebrar o app instalado. Avalie `start_url: '.'` e `scope: '.'` caso o deploy principal seja em subpath; atualmente `vite.config.ts` usa `'/'` por causa de Vercel/Render na raiz.
- **`lang: 'pt-BR'`**: deve permanecer igual em `index.html` e no manifesto em `vite.config.ts` para evitar tradução automática indesejada e manter a voz/acessibilidade corretas.
- **Cache do Service Worker**: rotas `/api/*` e `https://hello-world-pwa.onrender.com/api/*` precisam continuar em `NetworkOnly` em `vite.config.ts`.

## 7. Onde está cada coisa no código

- `server.ts` — Express, CORS, `/api/*`, pool TTS, observabilidade JSON, patch `/@vite/client`.
- `vite.config.ts` — configuração Vite e `VitePWA` (manifesto, ícones, Workbox `NetworkOnly` para `/api`).
- `src/App.tsx` — layout principal, skip link `"Ir para a conversa"`, cabeçalho, hero, rodapé com versão (`v0.6.0`).
- `src/components/AIChatSection.tsx` — seção de conversa, preferências, aviso `"Acordando o servidor…"`, limpeza de memória e renderização das bolhas.
- `src/components/VoiceMessagePlayer.tsx` — player estilo WhatsApp (play/pause `44×44`, seek, `1x/1.5x/2x`, `Ver texto`/`Ocultar texto`) e indicador **`Gerando voz…`**.
- `src/components/BrandMark.tsx`, `InstallModal.tsx` (focus trap, `Escape` e retorno de foco), `OfflineBanner.tsx` — identidade visual, guia de instalação e aviso offline.
- `src/hooks/useChatMemory.ts` — estado da conversa, chamadas `/api/chat` + `/api/tts` em segundo plano e controlador único de áudio.
- `src/hooks/useBackendWarmup.ts` — ping silencioso em `GET /api/health` ao montar o app para acordar o Render.
- `src/hooks/usePWAInstall.ts`, `useOnlineStatus.ts` — eventos `beforeinstallprompt` e conectividade.
- `src/lib/config.ts` — resolução de endpoints (`AI_ENDPOINT`, `TTS_ENDPOINT`, `CLIENT_ERROR_ENDPOINT`, `HEALTH_ENDPOINT`).
- `vercel.json` — headers de cache imutável em `/assets/*`, segurança e Content-Security-Policy para Vercel.
- `src/lib/memoryStore.ts` — persistência em IndexedDB com fallback para `localStorage`.
- `src/lib/observability.ts` — reporte de erros do cliente (`window.error`, `unhandledrejection`, HTTP).
- `src/index.css` — tokens de tema Tailwind e animação `.hw-wave-bar` com `prefers-reduced-motion`.
- `tests/e2e/app.spec.ts` — fluxos E2E (carregamento, memória, indicador/player de voz, fallback sem áudio).
- `tests/regression/pwa-and-layout.spec.ts` — regressão de versão, `/api/health`, `/api/observability`, manifesto, SW e responsividade.
- `docs/DECISOES.md` — histórico de erros encontrados, causa raiz, correção e evidência.
- `.github/workflows/ci.yml` — pipeline CI (lint, build e Playwright).
