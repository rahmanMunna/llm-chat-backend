// Light / dark theme. Default follows the system; a click saves the choice.
// (index.html applies the saved choice early, before the page paints.)

const KEY = 'theme';
const root = document.documentElement;
const button = document.getElementById('theme-toggle');

const SUN =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';

function currentTheme() {
  return root.dataset.theme
    ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

function updateButton() {
  const dark = currentTheme() === 'dark';
  button.innerHTML = dark ? SUN : MOON; // fixed icon strings, not user content
  button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}

export function initTheme() {
  updateButton();
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch {}
    updateButton();
  });
  // If the system theme changes and the user never chose one, follow it
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateButton);
}
