import { useEffect, useRef } from 'react';
import { Monitor, Share, Smartphone, X } from 'lucide-react';

interface InstallModalProps {
  isOpen: boolean;
  isIOS: boolean;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function InstallModal({ isOpen, isIOS, onClose }: InstallModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusInitial = () => {
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      } else {
        titleRef.current?.focus();
      }
    };
    const rafId = window.requestAnimationFrame(focusInitial);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focusable.length === 0) {
        e.preventDefault();
        titleRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || !panel.contains(active) || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || !panel.contains(active) || active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [isOpen]);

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
        ref={panelRef}
        className="w-full max-w-md rounded-t-3xl bg-[var(--color-surface)] px-6 pt-3 pb-6 shadow-2xl shadow-[#0f252b]/15 sm:rounded-3xl sm:p-8 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--color-hairline)] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              ref={titleRef}
              id="install-modal-title"
              tabIndex={-1}
              className="font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] focus:outline-none"
            >
              Instalar Hello World
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {isIOS
                ? 'Siga estes passos rápidos no Safari para adicionar o aplicativo à tela inicial.'
                : 'Você pode adicionar este aplicativo ao seu dispositivo direto pelo navegador.'}
            </p>
          </div>
          <button
            ref={closeButtonRef}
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
                  Toque no botão <strong className="font-semibold">Compartilhar</strong>{' '}
                  <Share className="inline h-4 w-4 align-text-bottom text-[var(--color-accent)]" aria-hidden="true" />{' '}
                  na barra inferior do Safari.
                </p>
              </div>
              <div className="flex items-start gap-3.5 py-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-semibold text-[var(--color-accent)] tabular-nums">
                  2
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  Role para baixo e escolha <strong className="font-semibold">Adicionar à Tela de Início</strong>.
                </p>
              </div>
              <div className="flex items-start gap-3.5 py-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-semibold text-[var(--color-accent)] tabular-nums">
                  3
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                  Confirme em <strong className="font-semibold">Adicionar</strong>. O aplicativo ficará pronto para abrir em tela cheia.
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
                  <p className="text-sm font-semibold text-[var(--color-ink)]">No celular (Android ou iPhone)</p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    No Android, abra o menu do Chrome e toque em <strong className="font-medium text-[var(--color-ink)]">Adicionar à tela inicial</strong>. No iPhone, use o botão <strong className="font-medium text-[var(--color-ink)]">Compartilhar</strong> no Safari.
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
          Entendi
        </button>
      </div>
    </div>
  );
}
