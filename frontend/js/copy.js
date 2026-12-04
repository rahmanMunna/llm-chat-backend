// A small "Copy" button that shows "Copied" for a moment after clicking.
// getText is a function, so it reads the text at click time.

const COPY_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

export function createCopyButton(getText, label = 'Copy') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn';
  setContent(btn, COPY_ICON, label);

  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setContent(btn, CHECK_ICON, 'Copied');
    } catch {
      setContent(btn, COPY_ICON, 'Copy failed');
    }
    setTimeout(() => setContent(btn, COPY_ICON, label), 1500);
  });
  return btn;
}

// The icons are fixed strings written by us (never model output), so innerHTML is safe here.
function setContent(btn, icon, text) {
  btn.innerHTML = icon;
  btn.appendChild(document.createTextNode(text));
}
