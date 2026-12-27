/**
 * Endpoint backend para as chamadas de IA.
 * No Render e em desenvolvimento usa "/api/chat" local.
 * Em origens estáticas (Vercel, GitHub Pages, PWA instalado a partir
 * delas) chama o backend do Render, onde a chave Gemini vive.
 * Pode ser substituído através da variável VITE_AI_ENDPOINT.
 */
const RENDER_BACKEND = 'https://hello-world-pwa.onrender.com/api/chat';

function defaultEndpoint(): string {
  if (typeof window === 'undefined') return '/api/chat';
  const host = window.location.hostname;
  if (host === 'localhost' || host.endsWith('.onrender.com')) return '/api/chat';
  return RENDER_BACKEND;
}

export const AI_ENDPOINT =
  import.meta.env.VITE_AI_ENDPOINT?.trim() || defaultEndpoint();
