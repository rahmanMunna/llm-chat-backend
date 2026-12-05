// All HTTP calls to our NestJS API live here.
// If a URL or the response format changes, only this file changes.

import { getUserId } from './user.js';

/** An error that carries the HTTP status, so callers can react to 400 vs 404 vs 502. */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Turn a failed response into one readable message. */
async function readError(res) {
  try {
    const data = await res.json();
    // Nest errors: { statusCode, message, error }. For a 400, message is an ARRAY.
    return [].concat(data.message ?? res.statusText).join(', ');
  } catch {
    return res.statusText || 'Request failed';
  }
}

/** One place that adds the headers, sends JSON, and checks the status. */
async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'X-User-Id': getUserId(),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiError(res.status, await readError(res));
  return res.json();
}

/** POST /api/chat — returns { conversation_id, reply, model, usage, latency_ms } */
export function sendMessage(message, conversationId) {
  // First message: leave conversation_id out entirely
  const body = conversationId ? { message, conversation_id: conversationId } : { message };
  return request('/chat', { method: 'POST', body });
}

/** GET /api/conversations — [{ id, title, created_at, updated_at }], newest first */
export function listConversations() {
  return request('/conversations');
}

/** GET /api/conversations/:id/messages — [{ role, content }], oldest first */
export function getMessages(conversationId) {
  return request(`/conversations/${conversationId}/messages`);
}

/** PATCH /api/conversations/:id — returns { id, title } */
export function renameConversation(conversationId, title) {
  return request(`/conversations/${conversationId}`, { method: 'PATCH', body: { title } });
}

/** DELETE /api/conversations/:id */
export function deleteConversation(conversationId) {
  return request(`/conversations/${conversationId}`, { method: 'DELETE' });
}

/** GET /api/memories — [{ id, content, created_at }] */
export function listMemories() {
  return request('/memories');
}

/** DELETE /api/memories/:id */
export function deleteMemory(memoryId) {
  return request(`/memories/${memoryId}`, { method: 'DELETE' });
}
