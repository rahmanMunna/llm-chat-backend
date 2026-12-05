// The list of previous chats. Draws the list and reports clicks to main.js
// through callbacks; it never calls the API itself.

const list = document.getElementById('conversation-list');
const emptyNote = document.getElementById('sidebar-empty');
const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('sidebar-backdrop');

const ICON_EDIT =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/></svg>';
const ICON_DELETE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>';

let handlers = { onOpen() {}, onRename() {}, onDelete() {} };

/** main.js passes in what to do when the user opens, renames or deletes a chat. */
export function initSidebar(h) {
  handlers = h;
  backdrop.addEventListener('click', closeSidebar);
}

/** Redraw the whole list. */
export function renderConversations(conversations, activeId) {
  list.replaceChildren(...conversations.map((c) => item(c, c.id === activeId)));
  emptyNote.hidden = conversations.length > 0;
}

/** Highlight the open chat without redrawing. */
export function setActive(activeId) {
  for (const li of list.children) {
    const active = li.dataset.id === activeId;
    li.classList.toggle('active', active);
    li.querySelector('.conv-open').toggleAttribute('aria-current', active);
  }
}

// Mobile: the sidebar slides in over the chat
export function openSidebar() {
  sidebar.classList.add('open');
  backdrop.hidden = false;
}
export function closeSidebar() {
  sidebar.classList.remove('open');
  backdrop.hidden = true;
}

function item(conversation, active) {
  const li = document.createElement('li');
  li.className = 'conv' + (active ? ' active' : '');
  li.dataset.id = conversation.id;

  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'conv-open';
  if (active) open.setAttribute('aria-current', 'true');
  const title = document.createElement('span');
  title.className = 'conv-title';
  title.textContent = conversation.title; // user text: textContent, never innerHTML
  const time = document.createElement('span');
  time.className = 'conv-time';
  time.textContent = relativeTime(conversation.updated_at);
  open.append(title, time);
  open.addEventListener('click', () => handlers.onOpen(conversation.id));

  const actions = document.createElement('div');
  actions.className = 'conv-actions';
  actions.append(
    iconButton(ICON_EDIT, `Rename "${conversation.title}"`, () => startRename(li, conversation)),
    deleteButton(conversation),
  );

  li.append(open, actions);
  return li;
}

function iconButton(icon, label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'conv-icon';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.innerHTML = icon; // our own fixed icon string
  b.addEventListener('click', onClick);
  return b;
}

/** Two-step delete: first click asks, second click deletes. No browser popup. */
function deleteButton(conversation) {
  const b = iconButton(ICON_DELETE, `Delete "${conversation.title}"`, () => {
    if (b.classList.contains('confirm')) {
      handlers.onDelete(conversation.id);
    } else {
      b.classList.add('confirm');
      b.textContent = 'Delete';
      b.setAttribute('aria-label', `Confirm delete "${conversation.title}"`);
    }
  });
  b.addEventListener('blur', () => {
    if (b.classList.contains('confirm')) {
      b.classList.remove('confirm');
      b.innerHTML = ICON_DELETE;
      b.setAttribute('aria-label', `Delete "${conversation.title}"`);
    }
  });
  return b;
}

/** Swap the title for a text box. Enter or leaving the box saves; Esc cancels. */
function startRename(li, conversation) {
  const open = li.querySelector('.conv-open');
  const input = document.createElement('input');
  input.className = 'conv-rename';
  input.value = conversation.title;
  input.maxLength = 120;
  input.setAttribute('aria-label', 'New title');

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    const next = input.value.trim();
    input.replaceWith(open);
    if (save && next && next !== conversation.title) handlers.onRename(conversation.id, next);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));

  open.replaceWith(input);
  input.focus();
  input.select();
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", or a date. */
function relativeTime(iso) {
  const then = new Date(iso);
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return 'Yesterday';
  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
