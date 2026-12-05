// Who is this browser? An anonymous user id, created once and kept forever.
// It's sent as the X-User-Id header on every API call (see api.js).
// A later lesson replaces this with real login.

const KEY = 'user_id';

export function getUserId() {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID(); // built into modern browsers (needs http://localhost or https)
    localStorage.setItem(KEY, id);
  }
  return id;
}
