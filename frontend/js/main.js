// Connects user actions to the API, the sidebar and the chat view.
// No fetch, no localStorage and no DOM building here — just the flow.

import {
  ApiError,
  deleteConversation,
  getMessages,
  listConversations,
  renameConversation,
  sendMessage,
} from './api.js';
import { initMemoryPanel, refreshMemories, refreshMemoriesSoon } from './memory.js';
import { clearConversationId, getConversationId, saveConversationId } from './session.js';
import {
  closeSidebar,
  initSidebar,
  openSidebar,
  renderConversations,
  setActive,
} from './sidebar.js';
import { initTheme } from './theme.js';
import {
  addAssistantMessage,
  addError,
  addUserMessage,
  refreshComposer,
  resetConversation,
  setBusy,
  showHistory,
  showTyping,
  takeInput,
  updateMeter,
} from './ui.js';

const form = document.getElementById('form');
const input = document.getElementById('input');
const newChatBtn = document.getElementById('new-chat');
const menuBtn = document.getElementById('menu');
const suggestions = document.getElementById('suggestions');

let busy = false;

// Every time the user switches chats this number changes. A reply that
// arrives after a switch belongs to the OLD chat, so we don't draw it.
let view = 0;

// ---- Sidebar ----
async function refreshSidebar() {
  try {
    renderConversations(await listConversations(), getConversationId());
  } catch {
    // The chat still works without the list; try again on the next message
  }
}

async function openConversation(id) {
  closeSidebar();
  if (id === getConversationId()) return;
  view++;
  saveConversationId(id);
  setActive(id);
  updateMeter(null);
  try {
    showHistory(await getMessages(id));
  } catch (err) {
    resetConversation();
    if (err instanceof ApiError && err.status === 404) {
      clearConversationId();
      await refreshSidebar(); // it was deleted elsewhere
    } else {
      addError("Couldn't open this chat.", ` ${err.message}`, () => openConversation(id));
    }
  }
}

function startNewChat() {
  view++;
  clearConversationId();
  setActive(null);
  resetConversation();
  closeSidebar();
  input.focus();
}

async function rename(id, title) {
  try {
    await renameConversation(id, title);
  } catch {
    // e.g. the chat was deleted elsewhere; the refresh below shows the truth
  }
  await refreshSidebar(); // shows the new title, or the old one if renaming failed
}

async function remove(id) {
  try {
    await deleteConversation(id);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) return; // keep it listed
  }
  if (id === getConversationId()) startNewChat();
  await refreshSidebar();
}

// ---- Send a message ----
async function handleSend(text, { showUser = true } = {}) {
  if (busy) return;
  busy = true;
  const myView = view;
  if (showUser) addUserMessage(text);
  setBusy(true);
  const typing = showTyping();

  try {
    const data = await sendMessage(text, getConversationId());
    typing.remove();
    if (myView !== view) return; // the user switched chats while waiting

    saveConversationId(data.conversation_id); // new chat: this is its id from now on
    addAssistantMessage(data.reply, data);
    updateMeter(data.usage?.prompt_tokens ?? null);
    refreshMemoriesSoon(); // new facts may have been learned from this message
  } catch (err) {
    typing.remove();
    if (myView !== view) return;
    // The user's text stays on screen; "Try again" re-sends it without repeating the bubble
    const retry = () => handleSend(text, { showUser: false });
    if (!(err instanceof ApiError)) {
      addError("Can't reach the server.", ' Check that the backend is running, then try again.', retry);
    } else if (err.status === 400) {
      addError('The message was not accepted.', ` ${err.message}`, null);
    } else if (err.status === 404) {
      clearConversationId();
      addError('This chat no longer exists.', ' Start a new chat to continue.', null);
    } else if (err.status === 502) {
      addError('The AI service did not answer.', ` ${err.message}`, retry);
    } else {
      addError(`Request failed (${err.status}).`, ` ${err.message}`, retry);
    }
  } finally {
    busy = false;
    setBusy(false);
    refreshSidebar(); // new chat appears / used chat moves to the top
  }
}

// ---- Events ----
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

suggestions.addEventListener('click', (e) => {
  const btn = e.target.closest('.suggestion');
  if (btn) handleSend(btn.textContent.trim());
});

// "New chat" no longer deletes anything: old chats stay in the sidebar
newChatBtn.addEventListener('click', startNewChat);
menuBtn.addEventListener('click', openSidebar);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSidebar();
});

// ---- Start ----
initTheme();
initSidebar({ onOpen: openConversation, onRename: rename, onDelete: remove });
initMemoryPanel();
refreshComposer();

(async () => {
  refreshMemories();
  await refreshSidebar();
  const id = getConversationId();
  if (id) {
    try {
      showHistory(await getMessages(id));
    } catch {
      clearConversationId(); // stored id is gone, so start clean
      setActive(null);
    }
  }
  input.focus();
})();
