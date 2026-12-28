# Changelog

Todas as alterações relevantes deste projeto serão documentadas neste arquivo.

O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e este projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.6.0] - 2026-12-28

### Adicionado
- **Skip link `"Ir para a conversa"`**: link acessível visível ao receber foco que leva o foco diretamente à seção `#assistente`.
- **Aquecimento silencioso do backend (`useBackendWarmup`)**: ping `GET` em `/api/health` (mesma base do chat) ao abrir o aplicativo para acordar o servidor gratuito do Render; se demorar mais de 3 segundos, exibe o aviso discreto **"Acordando o servidor…"** na área do chat até responder, sem bloquear nem mostrar erro em caso de falha.
- **`vercel.json`**: `Cache-Control: public, max-age=31536000, immutable` em `/assets/(.*)` e cabeçalhos `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Content-Security-Policy` compatível com fontes Google, backend Render, áudio (`blob:`/`data:`) e service worker.
- **Testes Playwright de acessibilidade**: navegação completa por teclado no modal de instalação (foco inicial, focus trap, Escape e retorno do foco ao botão que abriu), validação de alvos de toque `>= 44px` (incluindo player de voz) e presença/visibilidade do skip link ao focar.

### Corrigido
- **Gestão de foco no `InstallModal`**: foco inicial no botão fechar (título com `tabIndex={-1}`), focus trap circular (`Tab`/`Shift+Tab`), fechamento por `Escape` e restauração do foco ao controle que abriu o modal.
- **Alvos de toque mínimos (`>= 44px`)**: logo e links do cabeçalho (`Conversa`, `Recursos`), botão **Instalar**, **Preferências**, **Limpar memória**, confirmação inline (**Cancelar** / **Apagar tudo**), sugestões de mensagem, botões de tom, **Tentar novamente**, **Parar** reprodução, play/pause (`44×44`), velocidade de reprodução e **Ver texto** / **Ocultar texto**, preservando o layout mobile `390px` sem overflow horizontal.
- **Foco visível consistente**: links `Conversa`/`Recursos` (desktop e mobile instalado) e skip link agora usam o mesmo contorno `focus-visible` de `2px`, offset e cor `--color-accent`.
- **Contraste dos placeholders**: campos de mensagem e nome passaram a usar `--color-ink-muted` cheio com `opacity: 1` (sem opacidade reduzida).

### Verificado
- **`index.html`**: confirmado que o URL do Google Fonts já inclui `&display=swap`.

### Alterado
- Versão atualizada para `0.6.0` em `package.json`, rodapé da interface, fallback em `server.ts`, `README.md`, `AGENTS.md` e testes Playwright, sem alterar o comportamento do chat, da memória IndexedDB, do player de voz nem dos endpoints existentes.

## [0.5.1] - 2026-12-27

### Adicionado
- **`AGENTS.md`**: guia curto de continuidade na raiz do repositório cobrindo arquitetura (AI Studio, GitHub, Vercel, Render e Supabase/Neon), comandos de execução e testes, endpoints, diagnóstico via `/api/observability`, regras obrigatórias, armadilhas conhecidas e mapa de arquivos.
- **`docs/DECISOES.md`**: registro técnico de decisões e incidentes por versão no formato erro encontrado → causa raiz → correção → evidência (`v0.2.0` a `v0.5.1`).
- **Seção "Para agentes e mantenedores" no `README.md`**: links diretos para `AGENTS.md`, `docs/DECISOES.md`, `CHANGELOG.md`, repositório e ambientes de produção (Vercel, Render e GitHub Pages).

### Alterado
- **`CHANGELOG.md`**: separadas as entradas **`0.2.1`** (origens estáticas e CORS) e **`0.2.2`** (português brasileiro `pt-BR` na voz e na interface).
- Versão atualizada para `0.5.1` em `package.json`, rodapé da interface, `/api/health`, `README.md` e testes Playwright, sem alteração de comportamento funcional.

## [0.5.0] - 2026-12-27

### Adicionado
- **Indicador animado "Gerando voz…"**: enquanto o áudio TTS está sendo gerado em segundo plano, a bolha do assistente exibe uma animação de onda sonora (respeitando `prefers-reduced-motion`) que desaparece automaticamente quando o áudio fica pronto ou se o TTS falhar.
- **Player de voz estilo WhatsApp/Muse**: quando há áudio disponível, a bolha do assistente exibe o player como elemento principal com botão play/pause, barra de progresso clicável e operável por teclado (seek), tempo atual/total em algarismos tabulares e botão de velocidade alternando `1x → 1.5x → 2x`.
- **Transcrição recolhível**: botão discreto **Ver texto** / **Ocultar texto** recolhido por padrão quando há áudio, mantendo o texto completo como fallback quando o TTS falha.
- **Testes Playwright atualizados para v0.5.0**: simulação de atraso em `/api/tts` verificando a animação **Gerando voz…**, surgimento do player com seek e velocidade, alternância da transcrição e persistência em IndexedDB.

### Alterado
- Versão atualizada para `0.5.0` em `package.json`, no rodapé da interface, em `/api/health` e no `README.md`.

## [0.4.1] - 2026-12-27

### Alterado
- **Sincronização completa com produção (`v0.4.1`)**: alinhamento de versão em `package.json`, rodapé da interface, resposta de `/api/health`, `README.md` e testes Playwright.
- **Testes E2E e regressão atualizados**: cobertura para textos em português brasileiro (`mensagens salvas`, `Lembrando`, `Conectado à internet`, `Falando…`), fluxo desacoplado `/api/chat` (`audioPending: true`) + `/api/tts`, fallback silencioso quando `/api/tts` falha e verificação dos endpoints `/api/health`, `/api/observability` e `/api/client-error`.

## [0.4.0] - 2026-12-27

### Adicionado
- **Baixa latência com áudio em segundo plano**: `POST /api/chat` passa a responder imediatamente com `{ reply, audioPending: true }`, enquanto o frontend busca o áudio via `POST /api/tts { text }` em segundo plano e reproduz assim que chegar.
- **Pool resiliente de TTS**: suporte sequencial a `gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`, `gemini-3.1-flash-tts-preview` (Interactions API, `pt-BR`, voz `Kore`) e fallback `gemini-2.5-flash-preview-tts` (`generateContent`). Modelos com erro `429`/cota esgotada são marcados como esgotados e pulados automaticamente.

### Alterado
- Respostas de texto instruídas para no máximo **3 frases curtas** e áudio falado limitado a **400 caracteres**.

## [0.3.0] - 2026-12-27

### Adicionado
- **Observabilidade estruturada**: logs JSON para `chat_request`, `chat_ok`, `chat_error`, `tts_ok`, `tts_failed`, `tts_model_ok`, `tts_model_exhausted`, `tts_model_failed` e `client_error`.
- **Novos endpoints**: `GET /api/observability` (contadores, modelos esgotados e eventos recentes), `GET /api/health` (com `version` e `startedAt`) e `POST /api/client-error`.
- **Reporte de erros do cliente**: envio automático de `window.error`, `unhandledrejection` e erros HTTP do chat/TTS para `/api/client-error`.

## [0.2.2] - 2026-12-27

### Alterado
- **Português brasileiro (`pt-BR`)**: síntese de voz configurada explicitamente com `language: "pt-BR"` e sotaque brasileiro (corrigindo respostas em `pt-PT`), instrução do assistente em `pt-BR` (*você*, *celular*, *aplicativo*, *tela inicial*) e interface totalmente localizada (`mensagens salvas`, `Falando…`, `tela inicial`, `Conectado à internet`).

## [0.2.1] - 2026-12-27

### Adicionado
- **Suporte a origens estáticas e CORS**: em hospedagens estáticas (`*.vercel.app`, `*.github.io`), o frontend aponta automaticamente para `https://hello-world-pwa.onrender.com/api/chat` (corrigindo `404` em deploys estáticos); servidor configurado com CORS liberado em `/api/*`.

### Corrigido
- Correção do erro `SendBeforeConnectError: send was called before connect` no cliente Vite em modo middleware mantida intacta.

## [0.2.0] - 2026-12-27

### Adicionado
- **Resposta em áudio (TTS)**: síntese de voz no servidor com voz `Kore` e conversão segura PCM 24kHz → WAV, reprodução automática no frontend, botão de reproduzir novamente e indicador de fala.
- **Persistência opcional de áudio em IndexedDB** (com remoção automática no fallback `localStorage`).

## [0.1.0] - 2026-12-27

### Adicionado
- **PWA instalável**: manifesto web (`manifest.webmanifest`) válido em modo `standalone`, ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags de PWA e convite de instalação.
- **Suporte offline**: service worker registado automaticamente via `vite-plugin-pwa`, com exclusão explícita de `/api/*`.
- **IA embarcada e memória persistente local**: histórico de conversa visível, preferências de nome e tom salvas em IndexedDB, botão **Limpar memória** com confirmação inline.
- **Testes automatizados e CI**: suite Playwright (E2E + regressão) e workflow do GitHub Actions em `.github/workflows/ci.yml`.
