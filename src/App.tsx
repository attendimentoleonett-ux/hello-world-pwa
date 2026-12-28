import { useMemo, useState } from 'react';
import { Check, Download, Wifi, WifiOff } from 'lucide-react';
import { AIChatSection } from './components/AIChatSection';
import { BrandMark } from './components/BrandMark';
import { InstallModal } from './components/InstallModal';
import { OfflineBanner } from './components/OfflineBanner';
import { useBackendWarmup } from './hooks/useBackendWarmup';
import { useChatMemory } from './hooks/useChatMemory';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 19) return 'Boa tarde';
  return 'Boa noite';
}

export default function App() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const isServerWakingUp = useBackendWarmup();
  const chat = useChatMemory();
  const [showInstallModal, setShowInstallModal] = useState(false);

  const greeting = useMemo(() => getGreeting(), []);
  const savedName = chat.preferences.userName.trim();

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallModal(true);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <a
        href="#assistente"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-lg focus:bg-[var(--color-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
      >
        Ir para a conversa
      </a>

      <header className="pt-safe sticky top-0 z-30 border-b border-[var(--color-hairline)]/80 bg-[var(--color-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:gap-8 sm:px-8">
          <a
            href="/"
            className="font-display inline-flex min-h-[44px] items-center rounded-md px-1.5 text-lg font-semibold tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            Hello World
          </a>

          <nav aria-label="Navegação principal" className="hidden items-center gap-4 text-sm font-medium text-[var(--color-ink-muted)] sm:flex">
            <a
              href="#assistente"
              className="inline-flex min-h-[44px] items-center rounded-md px-2.5 transition-colors hover:text-[var(--color-ink)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Conversa
            </a>
            <a
              href="#recursos"
              className="inline-flex min-h-[44px] items-center rounded-md px-2.5 transition-colors hover:text-[var(--color-ink)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Recursos
            </a>
          </nav>

          {!isInstalled ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isInstallable ? 'Instalar app' : 'Instalar'}</span>
            </button>
          ) : (
            <a
              href="#assistente"
              className="inline-flex min-h-[44px] items-center rounded-md px-2 text-sm font-medium text-[var(--color-accent)] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] sm:hidden"
            >
              Conversa
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-12 sm:px-8 sm:py-16">
        <section className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
          <div className="mb-7 rounded-[22px] shadow-xl shadow-[#0f4c5c]/15">
            <BrandMark className="h-16 w-16 sm:h-20 sm:w-20" />
          </div>

          <p className="text-sm font-medium text-[var(--color-accent)]">
            {savedName ? `${greeting}, ${savedName}` : greeting}
          </p>

          <h1
            className="font-display mt-3 text-[clamp(3rem,8vw,5.25rem)] font-bold leading-[1.03] tracking-[-0.03em] text-[var(--color-ink)]"
            style={{ textWrap: 'balance' }}
          >
            Hello World
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-ink-muted)] sm:text-lg">
            Bem-vindo ao Hello World. Um aplicativo web simples, leve e bonito, com conversa com IA em português brasileiro e memória local no navegador — pronto para instalar na tela inicial e funcionar offline.
          </p>

          <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            {isInstalled ? (
              <div className="flex min-h-[48px] items-center gap-2.5 text-sm font-medium text-[var(--color-accent)]">
                <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Aplicativo instalado neste dispositivo</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[var(--color-accent)] px-7 py-3 text-sm font-semibold text-white shadow-md shadow-[#0f4c5c]/15 transition-all duration-150 hover:bg-[var(--color-accent-hover)] active:scale-[0.98] sm:w-auto whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isInstallable
                    ? 'Instalar aplicativo'
                    : isIOS
                      ? 'Instalar no iPhone ou iPad'
                      : 'Como instalar este aplicativo'}
                </span>
              </button>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[var(--color-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Conectado à internet</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Modo offline ativo</span>
                </>
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span>Suporte offline</span>
            <span aria-hidden="true">·</span>
            <span>Sem login</span>
          </div>
        </section>

        <AIChatSection
          messages={chat.messages}
          preferences={chat.preferences}
          backend={chat.backend}
          isLoaded={chat.isLoaded}
          isSending={chat.isSending}
          error={chat.error}
          statusNotice={chat.statusNotice}
          canRetry={Boolean(chat.lastFailedPrompt)}
          isOnline={isOnline}
          isServerWakingUp={isServerWakingUp}
          activeAudioMessageId={chat.activeAudioMessageId}
          playingMessageId={chat.playingMessageId}
          audioLoadingMessageId={chat.audioLoadingMessageId}
          currentTime={chat.currentTime}
          duration={chat.duration}
          playbackRate={chat.playbackRate}
          onSendMessage={chat.sendMessage}
          onRetry={chat.retryLastMessage}
          onUpdatePreferences={chat.updatePreferences}
          onClearMemory={chat.clearMemory}
          onPlayAudio={chat.playAudio}
          onSeekAudio={chat.seekAudio}
          onCyclePlaybackRate={chat.cyclePlaybackRate}
          onStopAudio={chat.stopAudio}
        />

        <section
          id="recursos"
          aria-label="Características principais"
          className="mt-16 scroll-mt-24 border-t border-[var(--color-hairline)] pt-10 sm:mt-20 sm:pt-12"
        >
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 sm:gap-10">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--color-ink)]">
                01. Instalável na tela inicial
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Adicione o ícone ao celular ou computador para abrir diretamente em uma janela própria, sem barras do navegador.
              </p>
            </div>

            <div>
              <h2 className="font-display text-base font-semibold text-[var(--color-ink)]">
                02. Memória local persistente
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                O histórico da conversa e suas preferências ficam salvos em IndexedDB no seu navegador, com opção clara para limpar tudo.
              </p>
            </div>

            <div>
              <h2 className="font-display text-base font-semibold text-[var(--color-ink)]">
                03. Respostas em texto e voz
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                O assistente responde em português brasileiro com player de voz, velocidade ajustável e transcrição opcional.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="pb-safe border-t border-[var(--color-hairline)]/80">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-5 py-6 text-xs text-[var(--color-ink-muted)] sm:flex-row sm:px-8">
          <span>Hello World · Aplicativo web progressivo</span>
          <span className="tabular-nums">v0.6.0 · 2026</span>
        </div>
      </footer>

      <InstallModal
        isOpen={showInstallModal}
        isIOS={isIOS}
        onClose={() => setShowInstallModal(false)}
      />
      <OfflineBanner />
    </div>
  );
}
