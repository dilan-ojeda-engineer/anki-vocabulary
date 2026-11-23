import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadPreferences } from './preferences';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Application root missing');
// Preferences are read synchronously by the views, so load them first.
void loadPreferences().finally(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
