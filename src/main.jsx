import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { registerServiceWorker } from './lib/pwa.js';
import './styles/tokens.css';
import './styles/global.css';
import './styles/components.css';

// Enable :active press transitions on iPhone Safari
document.addEventListener('touchstart', () => {}, { passive: true });
registerServiceWorker();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
