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

initTheme();
wakeServer();
applyFontPrefs(DEFAULT_FONT_PREFS);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>
);