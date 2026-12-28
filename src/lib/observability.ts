import { CLIENT_ERROR_ENDPOINT } from './config';

export interface ClientErrorReport {
  message: string;
  source?: string;
  stack?: string;
  context?: string;
  status?: number;
}

let listenersInstalled = false;

export function reportClientError(report: ClientErrorReport): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;

  const payload = {
    message: report.message.slice(0, 500),
    source: report.source?.slice(0, 160),
    stack: report.stack?.slice(0, 400),
    context: report.context?.slice(0, 80),
    status: report.status,
    url: window.location.pathname.slice(0, 240),
  };

  try {
    void fetch(CLIENT_ERROR_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never cascade telemetry failures into user-facing errors
    });
  } catch {
    // Ignore reporting failures
  }
}

export function installGlobalErrorReporting(): void {
  if (typeof window === 'undefined' || listenersInstalled) return;
  listenersInstalled = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    reportClientError({
      message: event.message || 'Erro de execução no navegador',
      source: event.filename || 'window.error',
      stack: event.error instanceof Error ? event.error.stack : undefined,
      context: 'window_error',
    });
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Rejeição de Promise não tratada';
    reportClientError({
      message,
      source: 'unhandledrejection',
      stack: reason instanceof Error ? reason.stack : undefined,
      context: 'unhandled_rejection',
    });
  });
}
