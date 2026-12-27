# Changelog

Todas as alterações relevantes deste projeto serão documentadas neste ficheiro.

O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-PT/1.1.0/) e este projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.1.0] - 2026-12-27

### Adicionado
- **PWA instalável**: manifesto web (`manifest.webmanifest`) válido em modo `standalone`, `theme_color`, `background_color`, ícones PNG (192×192, 512×512 normal e maskable, e 180×180 para iOS), meta tags de PWA e convite de instalação dentro da página com instruções para iOS e outros navegadores.
- **Suporte offline**: service worker registado automaticamente via `vite-plugin-pwa`, com cache dos recursos estáticos da aplicação e exclusão explícita de `/api/*` do cache.
- **IA embarcada**: área de conversa integrada dentro da página, com histórico de mensagens visível, sugestões rápidas de arranque, estados de carregamento e tratamento gracioso de erros e falta de ligação.
- **Endpoint backend configurável**: rota `POST /api/chat` em `server.ts` com integração Gemini no servidor (chave lida apenas de `GEMINI_API_KEY` em variável de ambiente do servidor) e suporte para `VITE_AI_ENDPOINT`.
- **Memória persistente local**: armazenamento no navegador via IndexedDB (com fallback automático para `localStorage`) para nome do utilizador, tom preferido das respostas e histórico da conversa entre visitas, mais botão **Limpar memória** com confirmação dentro da página.
- **Versionamento inicial**: versão `v0.1.0` registada em `package.json`, exibida no rodapé da interface e documentada neste ficheiro.
- **Testes automatizados e CI**: suite E2E e de regressão com Playwright cobrindo carregamento, manifesto PWA, service worker, área de IA, memória persistente, limpeza de memória e responsividade móvel/desktop, além do workflow do GitHub Actions em `.github/workflows/ci.yml`.
