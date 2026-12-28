# Changelog

Todas as alterações relevantes deste projeto serão documentadas neste ficheiro.

O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-PT/1.1.0/) e este projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.4.1] - 2026-12-27

### Corrigido
- **Cota de TTS**: modelo principal estourou 10/dia e o fallback levou 36,8s. Agora pool de 4 modelos TTS com cotas separadas; modelo esgotado é marcado e pulado. Eventos `tts_model_ok`, `tts_model_exhausted`, `tts_model_failed`.

## [0.4.0] - 2026-12-27

### Alterado
- **Latência**: `/api/chat` devolve o texto imediatamente e o áudio é gerado em segundo plano via `POST /api/tts`, tocando ao chegar. Respostas limitadas a 3 frases curtas e texto falado a 400 caracteres. Eventos `chat_ok`, `tts_ok` e `tts_failed` com latência separada.

## [0.3.0] - 2026-12-27

### Adicionado
- **Observabilidade**: logs estruturados JSON no servidor (chat_request, chat_ok_audio, chat_ok_text_only, chat_error, tts_primary_failed, tts_fallback_failed, client_error), contadores e eventos recentes em `GET /api/observability`, versão em `GET /api/health` e reporte de erros do cliente (window error, unhandled rejection, erro HTTP do chat) via `POST /api/client-error`.

## [0.2.2] - 2026-12-27

### Corrigido
- **Português brasileiro**: TTS estava configurado como `pt-PT`; agora `pt-BR` com sotaque brasileiro, instrução do assistente em pt-BR e textos da interface localizados (celular, tela inicial, mensagens salvas).

## [0.2.1] - 2026-12-27

### Corrigido
- **Endpoint de IA em origens estáticas**: PWA instalado a partir da Vercel/GitHub Pages chamava `/api/chat` na própria origem e recebia 404. Agora chama o backend do Render nessas origens, com CORS no servidor.

## [0.2.0] - 2026-12-27

### Adicionado
- **Resposta em áudio (TTS)**: o servidor `POST /api/chat` passa a usar `gemini-3.5-flash-lite` para gerar o texto e sintetiza a resposta falada (limitada a 800 caracteres) com `gemini-3.8-flash-lite-tts` e voz `Kore` (com fallback para `gemini-2.5-flash-preview-tts`), devolvendo `{ reply, audioBase64, audioMimeType: "audio/wav" }`.
- **Conversão segura PCM → WAV no servidor**: caso o modelo devolva PCM 24kHz sem cabeçalho, o servidor encapsula os bytes num ficheiro WAV válido antes de responder. Se o TTS falhar ou atingir cota, o endpoint responde apenas `{ reply }` sem interromper o chat.
- **Reprodução automática e controlos no frontend**: reprodução automática ao receber áudio, indicador visual **A falar…** com opção **Parar**, botão **Ouvir de novo** em cada resposta do assistente com áudio e persistência opcional do áudio em IndexedDB (com stripping automático no fallback `localStorage`).
- **Testes Playwright atualizados**: cobertura E2E para resposta com áudio WAV válido (botão de reproduzir visível) e resposta sem áudio (fallback em texto), além da validação da versão `v0.2.0` no rodapé.

### Alterado
- Versão atualizada para `0.2.0` em `package.json`, no rodapé da interface e no `README.md`.

## [0.1.0] - 2026-12-27

### Adicionado
- **PWA instalável**: manifesto web (`manifest.webmanifest`) válido em modo `standalone`, `theme_color`, `background_color`, ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags de PWA e convite de instalação dentro da página com instruções para iOS e outros navegadores.
- **Suporte offline**: service worker registado automaticamente via `vite-plugin-pwa`, com cache dos recursos estáticos da aplicação e exclusão explícita de `/api/*` do cache.
- **IA embarcada**: área de conversa integrada dentro da página, com histórico de mensagens visível, sugestões rápidas de arranque, estados de carregamento e tratamento gracioso de erros e falta de ligação.
- **Endpoint backend configurável**: rota `POST /api/chat` em `server.ts` com integração Gemini no servidor (chave lida apenas de `GEMINI_API_KEY` em variável de ambiente do servidor) e suporte para `VITE_AI_ENDPOINT`.
- **Memória persistente local**: armazenamento no navegador via IndexedDB (com fallback automático para `localStorage`) para nome do utilizador, tom preferido das respostas e histórico da conversa entre visitas, mais botão **Limpar memória** com confirmação dentro da página.
- **Versionamento inicial**: versão `v0.1.0` registada em `package.json`, exibida no rodapé da interface e documentada neste ficheiro.
- **Testes automatizados e CI**: suite E2E e de regressão com Playwright cobrindo carregamento, manifesto PWA, service worker, área de IA, memória persistente, limpeza de memória e responsividade móvel/desktop, além do workflow do GitHub Actions em `.github/workflows/ci.yml`.
