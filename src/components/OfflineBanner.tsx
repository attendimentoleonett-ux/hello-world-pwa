import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-xl bg-[#0f252b] px-4 py-3 text-sm font-medium text-white shadow-lg shadow-[#0f252b]/20 sm:left-auto sm:right-6 sm:w-auto"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[var(--color-signal)]" aria-hidden="true" />
      <span>Sem conexão — o aplicativo continua disponível offline.</span>
    </div>
  );
}
