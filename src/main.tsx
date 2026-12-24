import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Self-hosted variable fonts (no third-party request, no render-blocking stylesheet).
// Jakarta italics stay synthesised, as before; Playfair italic is used in the hero.
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import './styles/index.css';
import { RootErrorBoundary } from './components/system/RootErrorBoundary';
import { installChunkReloadGuard } from './utils/chunkReload';

// After a deploy, tabs that were already open ask for chunks that no longer
// exist. Reload once so they pick up the new build instead of breaking.
installChunkReloadGuard();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>,
);
