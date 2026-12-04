// A small, SAFE markdown renderer for LLM replies.
//
// LLMs answer in markdown (lists, **bold**, `code`, ``` code blocks ```).
// Showing it as raw text looks bad; using a library + innerHTML risks XSS.
// So we build real DOM nodes ourselves and only ever insert text with
// createTextNode / textContent. No HTML from the model is ever executed.
//
// Supported: paragraphs, # headings, - / * / 1. lists, > quotes,
// ``` fenced code ```, `inline code`, **bold**, *italic*, [links](https://...).

import { createCopyButton } from './copy.js';

/** Render markdown text into a DocumentFragment. */
export function renderMarkdown(text) {
  const frag = document.createDocumentFragment();
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // ```lang ... ```  (an unclosed fence runs to the end, e.g. a cut-off reply)
    const fence = line.match(/^\s*```\s*([\w+-]*)/);
    if (fence) {
      const code = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      i++; // skip the closing fence
      frag.appendChild(codeBlock(code.join('\n'), fence[1]));
      continue;
    }

    // # Heading  (model's h1 shown as h2: the page already has a title)
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = Math.min(heading[1].length + 1, 4);
      const h = document.createElement(`h${level}`);
      appendInline(h, heading[2]);
      frag.appendChild(h);
      i++;
      continue;
    }

    // > quote
    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ''));
      const bq = document.createElement('blockquote');
      appendInline(bq, quote.join('\n'));
      frag.appendChild(bq);
      continue;
    }

    // - item / * item   or   1. item
    const listMatch = line.match(/^\s*([-*+]|\d+[.)])\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const list = document.createElement(ordered ? 'ol' : 'ul');
      const itemRe = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      while (i < lines.length && itemRe.test(lines[i])) {
        const li = document.createElement('li');
        appendInline(li, lines[i].match(itemRe)[1]);
        list.appendChild(li);
        i++;
      }
      frag.appendChild(list);
      continue;
    }

    // blank line
    if (!line.trim()) { i++; continue; }

    // paragraph: consecutive non-special lines
    const para = [];
    while (
      i < lines.length && lines[i].trim() &&
      !/^\s*```/.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) &&
      !/^\s*>/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])
    ) para.push(lines[i++]);
    const p = document.createElement('p');
    appendInline(p, para.join('\n'));
    frag.appendChild(p);
  }

  return frag;
}

/** A code block with a small header: language name + Copy button. */
function codeBlock(code, lang) {
  const wrap = document.createElement('div');
  wrap.className = 'codeblock';

  const head = document.createElement('div');
  head.className = 'codeblock-head';
  const label = document.createElement('span');
  label.textContent = lang || 'code';
  head.append(label, createCopyButton(() => code, 'Copy code'));

  const pre = document.createElement('pre');
  const el = document.createElement('code');
  el.textContent = code;
  pre.appendChild(el);

  wrap.append(head, pre);
  return wrap;
}

// Inline tokens, tried left to right: `code`, **bold**, *italic* / _italic_, [text](url)
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_)|(\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\))/;

/** Append inline-formatted text to an element, safely. */
function appendInline(parent, text) {
  let rest = text;
  while (rest) {
    const m = rest.match(INLINE);
    if (!m) { parent.appendChild(document.createTextNode(rest)); break; }

    if (m.index > 0) parent.appendChild(document.createTextNode(rest.slice(0, m.index)));
    const token = m[0];

    if (m[1]) {
      const c = document.createElement('code');
      c.textContent = token.slice(1, -1);
      parent.appendChild(c);
    } else if (m[2]) {
      const b = document.createElement('strong');
      appendInline(b, token.slice(2, -2));
      parent.appendChild(b);
    } else if (m[3]) {
      const em = document.createElement('em');
      appendInline(em, token.slice(1, -1));
      parent.appendChild(em);
    } else if (m[4]) {
      const [, label, url] = token.match(/^\[([^\]]+)\]\((.+)\)$/);
      // Only real web links. "javascript:" URLs are a classic XSS trick.
      if (/^https?:\/\//i.test(url)) {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = label;
        parent.appendChild(a);
      } else {
        parent.appendChild(document.createTextNode(label));
      }
    }
    rest = rest.slice(m.index + token.length);
  }
}
