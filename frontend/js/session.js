// Which conversation is open right now, kept across page refreshes.
// The messages themselves live on the server; we only keep the id.

const KEY = 'conversation_id';

// Before Step 4 this was called session_id; drop the old key once.
localStorage.removeItem('session_id');

export function getConversationId() {
  return localStorage.getItem(KEY);
}

export function saveConversationId(id) {
  localStorage.setItem(KEY, id);
}

export function clearConversationId() {
  localStorage.removeItem(KEY);
}
