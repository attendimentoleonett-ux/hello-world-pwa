import { useEffect, useState } from 'react';
import { HEALTH_ENDPOINT } from '../lib/config';

const WAKE_NOTICE_DELAY_MS = 3000;

/**
 * Faz um ping silencioso em /api/health ao abrir o app para acordar o servidor gratuito (Render).
 * Se demorar mais de 3 segundos, sinaliza isWakingUp para exibir aviso discreto até responder.
 * Nunca bloqueia a interface nem exibe erro caso falhe.
 */
export function useBackendWarmup(): boolean {
  const [isWakingUp, setIsWakingUp] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      if (active) {
        setIsWakingUp(true);
      }
    }, WAKE_NOTICE_DELAY_MS);

    void fetch(HEALTH_ENDPOINT, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })
      .catch(() => {
        // Silencioso por design: não bloqueia nem exibe erro visível.
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) {
          setIsWakingUp(false);
        }
      });

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  return isWakingUp;
}
