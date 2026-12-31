import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { initTheme } from './theme';
import { applyFontPrefs, DEFAULT_FONT_PREFS } from './fonts';
import { wakeServer } from './api/client';
import App from './App';
import './styles/global.css';
import './styles/shell-fix.css';
import './styles/phone.css';

initTheme();
wakeServer();
applyFontPrefs(DEFAULT_FONT_PREFS);

/* Keeps the site on this computer, so it opens with no internet (see scripts/offline.js). */
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>
);