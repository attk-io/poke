import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

async function init() {
  // Load editorial fonts (document-level so they're available inside shadow DOM)
  if (!document.querySelector('link[data-devinspector-fonts]')) {
    const fontLink = document.createElement('link');
    fontLink.rel = 'stylesheet';
    fontLink.href =
      'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,200..700;1,9..40,200..700&family=Instrument+Serif:ital@0;1&display=swap';
    fontLink.dataset.devinspectorFonts = '';
    document.head.appendChild(fontLink);
  }

  // Fetch pre-built CSS from the vite plugin endpoint
  const cssRes = await fetch('/@devinspector/client.css');
  const cssText = await cssRes.text();

  // Create host element
  const host = document.createElement('div');
  host.id = '__devinspector-root';
  host.style.cssText =
    'position: fixed; z-index: 2147483647; pointer-events: none; top: 0; left: 0; width: 0; height: 0;';
  document.body.appendChild(host);

  // Attach shadow root
  const shadow = host.attachShadow({ mode: 'open' });

  // Inject CSS
  const style = document.createElement('style');
  style.textContent = cssText;
  shadow.appendChild(style);

  // Create mount point
  const mount = document.createElement('div');
  mount.id = '__devinspector-mount';
  mount.style.cssText =
    'position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 2147483647;';
  shadow.appendChild(mount);

  // Mount React
  const root = ReactDOM.createRoot(mount);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

// Wait for DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void init());
} else {
  void init();
}
