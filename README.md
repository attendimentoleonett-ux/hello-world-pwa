# Hello World (PWA com IA e memória local) — v0.1.0

Aplicação **Hello World** em português construída como uma **Progressive Web App (PWA)** instalável, com conversa com IA através de um endpoint backend configurável, memória persistente guardada localmente no navegador, testes automatizados com Playwright e pipeline CI no GitHub Actions.

- **Versão atual**: `v0.1.0` (ver [`CHANGELOG.md`](./CHANGELOG.md))

## Funcionalidades principais

- **PWA instalável**: manifesto web (`manifest.webmanifest`) em modo `standalone`, ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags `theme-color` e convite de instalação integrado.
- **Suporte offline**: service worker registado automaticamente via `vite-plugin-pwa`, com cache dos ficheiros estáticos da aplicação e exclusão explícita de `/api/*` do cache.
- **Conversa com IA embarcada**: histórico visível dentro da página, sugestões rápidas de arranque, estados de carregamento e tratamento gracioso de erros ou falta de ligação.
- **Memória local persistente (IndexedDB)**: guarda o nome do utilizador, o tom preferido das respostas e o histórico completo das mensagens entre visitas (com fallback automático para `localStorage` caso IndexedDB não esteja disponível).
- **Limpeza de memória**: botão claro **Limpar memória** com confirmação dentro da página para apagar todo o histórico e preferências guardados localmente.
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
npm run test:e2e         # Executa apenas os fluxos E2E (carregamento, IA, memória local e limpeza)
npm run test:regression  # Executa apenas os testes de regressão (versão, manifesto, ícones, SW e responsividade)
```

Os testes compilam automaticamente a aplicação (`npm run build`), sobem o servidor em modo de produção numa porta dedicada (`4173`) e simulam `/api/chat` localmente via Playwright, pelo que **não precisam de chave de API nem de serviços pagos**.

## Como funciona o endpoint de IA

O frontend nunca chama diretamente o Gemini nem contém chaves de API. Todos os pedidos seguem para um endpoint configurável definido em `src/lib/config.ts`:

```ts
export const AI_ENDPOINT =
  import.meta.env.VITE_AI_ENDPOINT?.trim() || '/api/chat';
```

Por omissão, o pedido é enviado para `POST /api/chat`, servido por `server.ts` (Express + `@google/genai`).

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

**Resposta esperada (`200 OK`, JSON):**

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
   - No AI Studio, utilize a opção **Publish** após confirmar que os segredos do servidor estão definidos em **Settings > Secrets**.
   - Num servidor Node.js externo, execute `npm run build` e inicie com `NODE_ENV=production npm start` (definindo `GEMINI_API_KEY` e, opcionalmente, `PORT` no ambiente do servidor).
   - Para atualizar a versão em futuros lançamentos, siga [Versionamento Semântico](https://semver.org/lang/pt-BR/) em `package.json`, no rodapé da interface e no `CHANGELOG.md`.
