/**
 * Endpoint backend configurável para as chamadas de IA.
 * Por omissão usa "/api/chat" servido pelo backend local (server.ts).
 * Pode ser substituído através da variável de ambiente VITE_AI_ENDPOINT.
 */
export const AI_ENDPOINT =
  import.meta.env.VITE_AI_ENDPOINT?.trim() || '/api/chat';
