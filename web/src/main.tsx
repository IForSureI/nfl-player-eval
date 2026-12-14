import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import '@fontsource-variable/figtree';
import App from './App';
import { IS_DEMO } from './api/client';
import { AuthProvider } from './auth/AuthContext';
import './index.css';

// GitHub Pages serves static files only, so the demo keeps routes after a # to survive reloads.
const Router = IS_DEMO ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <AuthProvider>
        <App />
      </AuthProvider>
    </Router>
  </StrictMode>,
);
