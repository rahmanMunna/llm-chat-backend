// Connects user actions to the API, the session and the UI.
// No fetch, no localStorage and no DOM building here — just the flow.

import { ApiError, deleteSession, getHistory, sendMessage } from './api.js';
import { clearSessionId, getSessionId, saveSessionId } from './session.js';
import { initTheme } from './theme.js';
import {
  addAssistantMessage,
  addError,
  addUserMessage,
  refreshComposer,
  resetConversation,
  setBusy,
  showTyping,
  takeInput,
  updateMeter,
} from './ui.js';

const form = document.getElementById('form');
const input = document.getElementById('input');
const newChatBtn = document.getElementById('new-chat');
const suggestions = document.getElementById('suggestions');

let busy = false;

// ---- Send a message ----
async function handleSend(text, { showUser = true } = {}) {
  if (busy) return;
  busy = true;
  if (showUser) addUserMessage(text);
  setBusy(true);
  const typing = showTyping();

  try {
    const data = await sendMessage(text, getSessionId());
    saveSessionId(data.session_id);
    typing.remove();
    addAssistantMessage(data.reply, data);
    updateMeter(data.usage?.prompt_tokens ?? null);
  } catch (err) {
    typing.remove();
    // The user's text stays on screen; "Try again" re-sends it without repeating the bubble
    const retry = () => handleSend(text, { showUser: false });
    if (!(err instanceof ApiError)) {
      addError("Can't reach the server.", ' Check that the backend is running, then try again.', retry);
    } else if (err.status === 400) {
      addError('The message was not accepted.', ` ${err.message}`, null);
    } else if (err.status === 502) {
      addError('The AI service did not answer.', ` ${err.message}`, retry);
    } else {
      addError(`Request failed (${err.status}).`, ` ${err.message}`, retry);
    }
  } finally {
    busy = false;
    setBusy(false);
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault(); // stop the browser from reloading the page
  const text = takeInput();
  if (text) handleSend(text);
});

// Enter sends, Shift+Enter adds a new line
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
});

input.addEventListener('input', refreshComposer);

// Clicking a suggestion sends it
suggestions.addEventListener('click', (e) => {
  const btn = e.target.closest('.suggestion');
  if (btn) handleSend(btn.textContent.trim());
});

// ---- New chat: forget on the server AND in the browser ----
newChatBtn.addEventListener('click', async () => {
  const id = getSessionId();
  if (id) {
    try {
      await deleteSession(id);
    } catch {
      // Even if the server call fails, still start fresh locally
    }
  }
  clearSessionId();
  resetConversation();
  input.focus();
});

// ---- On page load: restore the conversation, if any ----
async function restore() {
  const id = getSessionId();
  if (!id) return;
  try {
    const messages = await getHistory(id);
    messages.forEach((m) =>
      m.role === 'user' ? addUserMessage(m.content) : addAssistantMessage(m.content),
    );
  } catch {
    clearSessionId(); // stored id is invalid, so start clean
  }
}

initTheme();
refreshComposer();
restore();
input.focus();
