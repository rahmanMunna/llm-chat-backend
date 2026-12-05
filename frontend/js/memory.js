// The "Memory" panel at the bottom of the sidebar: what the assistant
// remembers about you across ALL chats, with a way to make it forget.

import { deleteMemory, listMemories } from './api.js';

const panel = document.getElementById('memory-panel');
const list = document.getElementById('memory-list');
const count = document.getElementById('memory-count');
const emptyNote = document.getElementById('memory-empty');

const ICON_X =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export async function refreshMemories() {
  try {
    render(await listMemories());
  } catch {
    // Not critical: the chat works without the panel
  }
}

/** Facts are learned in the background after a reply, so check again a moment later. */
export function refreshMemoriesSoon() {
  setTimeout(refreshMemories, 4000);
}

export function initMemoryPanel() {
  panel.addEventListener('toggle', () => {
    if (panel.open) refreshMemories();
  });
}

function render(memories) {
  count.textContent = String(memories.length);
  emptyNote.hidden = memories.length > 0;
  list.replaceChildren(...memories.map(item));
}

function item(memory) {
  const li = document.createElement('li');
  li.className = 'memory-item';

  const text = document.createElement('span');
  text.textContent = memory.content; // model-written text: textContent only

  const forget = document.createElement('button');
  forget.type = 'button';
  forget.className = 'conv-icon';
  forget.innerHTML = ICON_X;
  forget.setAttribute('aria-label', `Forget "${memory.content}"`);
  forget.title = 'Forget';

  // Two-step, like deleting a chat: first click asks, second click forgets
  forget.addEventListener('click', async () => {
    if (!forget.classList.contains('confirm')) {
      forget.classList.add('confirm');
      forget.textContent = 'Forget';
      return;
    }
    try {
      await deleteMemory(memory.id);
    } finally {
      refreshMemories();
    }
  });
  forget.addEventListener('blur', () => {
    forget.classList.remove('confirm');
    forget.innerHTML = ICON_X;
  });

  li.append(text, forget);
  return li;
}
