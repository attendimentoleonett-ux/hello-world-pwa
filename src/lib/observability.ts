import { AI_ENDPOINT } from './config';

const CLIENT_ERROR_ENDPOINT = AI_ENDPOINT.replace(/\/api\/chat$/, '/api/client-error');

export function reportClientError(kind: string, message: string) {
  try {
    const payload = JSON.stringify({
      kind, message: message.slice(0, 300),
      origin: window.location.origin, version: '0.3.0',
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(CLIENT_ERROR_ENDPOINT, new Blob([payload], { type: 'application/json' }));
    } else {
      void fetch(CLIENT_ERROR_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true });
    }
  } catch { /* observabilidade nunca quebra o app */ }
}

export function installClientObservability() {
  window.addEventListener('error', (e) => reportClientError('window_error', e.message || 'erro desconhecido'));
  window.addEventListener('unhandledrejection', (e) => reportClientError('unhandled_rejection', String(e.reason).slice(0, 300)));
}
