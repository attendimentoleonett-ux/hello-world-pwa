const RENDER_API_BASE = 'https://hello-world-pwa.onrender.com';

function isStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.vercel.app') || host.endsWith('.github.io');
}

function resolveChatEndpoint(): string {
  const configured = import.meta.env.VITE_AI_ENDPOINT?.trim();
  if (configured) return configured;
  if (isStaticHost()) return `${RENDER_API_BASE}/api/chat`;
  return '/api/chat';
}

function resolveSiblingEndpoint(chatEndpoint: string, targetPath: string): string {
  if (chatEndpoint.endsWith('/api/chat')) {
    return `${chatEndpoint.slice(0, -'/api/chat'.length)}${targetPath}`;
  }
  if (isStaticHost()) return `${RENDER_API_BASE}${targetPath}`;
  return targetPath;
}

/**
 * Endpoints backend configuráveis.
 * Em origens estáticas (Vercel / GitHub Pages), usa o backend no Render por padrão.
 * Em desenvolvimento/produção integrada, usa rotas relativas (/api/*).
 */
export const AI_ENDPOINT = resolveChatEndpoint();
export const TTS_ENDPOINT = resolveSiblingEndpoint(AI_ENDPOINT, '/api/tts');
export const CLIENT_ERROR_ENDPOINT = resolveSiblingEndpoint(AI_ENDPOINT, '/api/client-error');
export const HEALTH_ENDPOINT = resolveSiblingEndpoint(AI_ENDPOINT, '/api/health');
