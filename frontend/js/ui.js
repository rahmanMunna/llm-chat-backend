// Everything that draws on the page lives here.
// Rule: model output is only ever inserted as text (textContent / renderMarkdown).

import { createCopyButton } from './copy.js';
import { renderMarkdown } from './markdown.js';

const log = document.getElementById('log');
const scroller = document.getElementById('scroller');
const empty = document.getElementById('empty');
const input = document.getElementById('input');
const sendBtn = document.getElementById('send');
const counter = document.getElementById('counter');
const meter = document.getElementById('meter');
const meterFill = document.getElementById('meter-fill');
const meterValue = document.getElementById('meter-value');

const MAX_CHARS = 4000;          // same as @MaxLength(4000) in the backend DTO
const METER_FULL_AT = 8000;      // tokens shown as a "full" bar (visual scale only)

function scrollToEnd() {
  // Wait one frame so the new message is laid out before measuring
  requestAnimationFrame(() => { scroller.scrollTop = scroller.scrollHeight; });
}

function hideEmptyState() {
  empty.hidden = true;
}

/** The user's message: a tinted pill on the right. */
export function addUserMessage(text) {
  hideEmptyState();
  const div = document.createElement('div');
  div.className = 'msg-user';
  div.textContent = text;
  log.appendChild(div);
  scrollToEnd();
}

/**
 * The assistant's reply: rendered markdown, plus an optional receipt
 * (data = the API response, or null for messages restored from history).
 */
export function addAssistantMessage(text, data = null) {
  hideEmptyState();
  const wrap = document.createElement('article');
  wrap.className = 'msg-assistant';

  const body = document.createElement('div');
  body.className = 'md';
  body.appendChild(renderMarkdown(text));
  wrap.appendChild(body);

  const receipt = document.createElement('div');
  receipt.className = 'receipt';
  if (data) {
    const u = data.usage ?? {};
    receipt.append(
      span('model', data.model),
      span('', `${(data.latency_ms / 1000).toFixed(1)} s`),
      span('', `${u.prompt_tokens ?? '?'} in, ${u.completion_tokens ?? '?'} out`),
    );
  }
  receipt.appendChild(createCopyButton(() => text, 'Copy'));
  wrap.appendChild(receipt);

  log.appendChild(wrap);
  scrollToEnd();
}

function span(className, text) {
  const s = document.createElement('span');
  if (className) s.className = className;
  s.textContent = text;
  return s;
}

/** Three pulsing dots while we wait. Returns the element so it can be removed. */
export function showTyping() {
  const div = document.createElement('div');
  div.className = 'typing';
  div.setAttribute('aria-label', 'The assistant is replying');
  div.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
  log.appendChild(div);
  scrollToEnd();
  return div;
}

/** An error with a clear title, the server's message, and an optional "Try again". */
export function addError(title, detail, onRetry) {
  hideEmptyState();
  const div = document.createElement('div');
  div.className = 'msg-error';
  div.setAttribute('role', 'alert');
  div.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>';

  const body = document.createElement('div');
  body.className = 'error-body';
  const strong = document.createElement('strong');
  strong.textContent = title;
  body.appendChild(strong);
  if (detail) body.appendChild(document.createTextNode(detail));
  div.appendChild(body);

  if (onRetry) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'retry';
    btn.textContent = 'Try again';
    btn.addEventListener('click', () => {
      div.remove();
      onRetry();
    });
    div.appendChild(btn);
  }

  log.appendChild(div);
  scrollToEnd();
}

/** Show a saved conversation (from the sidebar or after a refresh). */
export function showHistory(messages) {
  resetConversation();
  messages.forEach((m) =>
    m.role === 'user' ? addUserMessage(m.content) : addAssistantMessage(m.content),
  );
}

/** Back to the empty "Ask a question" screen. */
export function resetConversation() {
  [...log.children].forEach((el) => { if (el !== empty) el.remove(); });
  empty.hidden = false;
  updateMeter(null);
}

/** The context meter: prompt tokens of the last request. */
export function updateMeter(promptTokens) {
  if (promptTokens == null) {
    meter.hidden = true;
    meterFill.style.width = '0';
    return;
  }
  meter.hidden = false;
  const pct = Math.min(100, (promptTokens / METER_FULL_AT) * 100);
  meterFill.style.width = `${Math.max(pct, 2)}%`;
  meterValue.textContent = `${promptTokens.toLocaleString()} tokens`;
}

/** Lock the composer while waiting (prevents double-sends). */
export function setBusy(busy) {
  sendBtn.disabled = busy || !input.value.trim();
  input.setAttribute('aria-busy', String(busy));
  if (!busy) input.focus();
}

/** Read and clear the textarea. Returns '' if it only had spaces. */
export function takeInput() {
  const text = input.value.trim();
  input.value = '';
  refreshComposer();
  return text;
}

/** Grow the textarea with its content, update the counter and the Send button. */
export function refreshComposer() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 200)}px`;

  const len = input.value.length;
  counter.hidden = len < MAX_CHARS * 0.85;
  counter.textContent = `${len.toLocaleString()} / ${MAX_CHARS.toLocaleString()}`;
  counter.classList.toggle('near-limit', len >= MAX_CHARS);

  if (input.getAttribute('aria-busy') !== 'true') {
    sendBtn.disabled = !input.value.trim();
  }
}
