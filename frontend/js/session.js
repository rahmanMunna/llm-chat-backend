// Remembers which conversation we're in, across page refreshes.
// The messages themselves live on the server; we only keep the id.

const KEY = 'session_id';

export function getSessionId() {
  return localStorage.getItem(KEY);
}

export function saveSessionId(id) {
  localStorage.setItem(KEY, id);
}

export function clearSessionId() {
  localStorage.removeItem(KEY);
}