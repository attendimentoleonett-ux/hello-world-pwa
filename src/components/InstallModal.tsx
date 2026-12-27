import { useEffect } from 'react';
import { Monitor, Share, Smartphone, X } from 'lucide-react';

interface InstallModalProps {
  isOpen: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export function InstallModal({ isOpen, isIOS, onClose }: InstallModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f252b]/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-[var(--color-surface)] px-6 pt-3 pb-6 shadow-2xl shadow-[#0f252b]/15 sm:rounded-3xl sm:p-8 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--color-hairline)] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="install-modal-title"
              className="font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)]"
            >
              Instalar Hello World
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {isIOS
                ? 'Siga estes passos rápidos no Safari para adicionar a aplicação ao ecrã principal.'
                : 'Pode adicionar esta aplicação ao seu dispositivo diretamente a partir do navegador.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de instalação"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 divide-y divide-[var(--color-hairline)] border-t border-b border-[var(--color-hairline)]">
          {isIOS ? (
            <>
              <div className="flex items-start gap-3.5 py-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-semibold text-[var(--color-accent)] tabular-nums">
                  1
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  Toque no botão <strong className="font-semibold">Partilhar</strong>{' '}
                  <Share className="inline h-4 w-4 align-text-bottom text-[var(--color-accent)]" aria-hidden="true" />{' '}
                  na barra inferior do Safari.
                </p>
              </div>
              <div className="flex items-start gap-3.5 py-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-semibold text-[var(--color-accent)] tabular-nums">
                  2
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  Deslize para baixo e escolha <strong className="font-semibold">Adicionar ao ecrã principal</strong>.
                </p>
              </div>
              <div className="flex items-start gap-3.5 py-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-semibold text-[var(--color-accent)] tabular-nums">
                  3
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  Confirme em <strong className="font-semibold">Adicionar</strong>. A aplicação ficará pronta para abrir em ecrã inteiro.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3.5 py-4">
                <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">No computador (Chrome ou Edge)</p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    Clique no ícone de instalação na barra de endereços ou abra o menu do navegador e selecione <strong className="font-medium text-[var(--color-ink)]">Instalar Hello World</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5 py-4">
                <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">No telemóvel (Android ou iPhone)</p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    No Android, abra o menu do Chrome e toque em <strong className="font-medium text-[var(--color-ink)]">Adicionar ao ecrã principal</strong>. No iPhone, use o botão <strong className="font-medium text-[var(--color-ink)]">Partilhar</strong> no Safari.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--color-accent)] px-6 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
