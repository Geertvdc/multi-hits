/** Page styles that React Native has no words for. Does nothing on phones. */
export function installWebStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('multi-hits')) return;
  const style = document.createElement('style');
  style.id = 'multi-hits';
  style.textContent = `
    html, body { background: #14110F; color-scheme: dark; overscroll-behavior: none; }
    :focus-visible { outline: 3px solid #FFD23F !important; outline-offset: 3px; }
    input:focus-visible { outline: none !important; }
    :focus:not(:focus-visible) { outline: none; }
    * { scrollbar-width: thin; scrollbar-color: #4A4038 transparent; -webkit-tap-highlight-color: transparent; }
  `;
  document.head.append(style);
}
