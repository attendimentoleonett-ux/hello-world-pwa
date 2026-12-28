import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { installGlobalErrorReporting } from './lib/observability';
import './index.css';

installGlobalErrorReporting();

registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(<App />);
