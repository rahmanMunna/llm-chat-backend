// All HTTP calls to our NestJS API live here.
// If the URL or the response format changes, only this file changes.

const BASE = '/api/chat';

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

/** An error that carries the HTTP status, so callers can react to 400 vs 502. */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** POST /api/chat — returns { session_id, reply, model, usage, latency_ms } */
export async function sendMessage(message, sessionId) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // First message: leave session_id out entirely
    body: JSON.stringify(sessionId ? { message, session_id: sessionId } : { message }),
  });
  if (!res.ok) throw new ApiError(res.status, await readError(res));
  return res.json();
}

/** GET /api/chat/:sessionId/messages — returns [{ role, content }, ...] */
export async function getHistory(sessionId) {
  const res = await fetch(`${BASE}/${sessionId}/messages`);
  if (!res.ok) throw new ApiError(res.status, await readError(res));
  return res.json();
}

/** DELETE /api/chat/:sessionId */
export async function deleteSession(sessionId) {
  const res = await fetch(`${BASE}/${sessionId}`, { method: 'DELETE' });
  if (!res.ok) throw new ApiError(res.status, await readError(res));
}