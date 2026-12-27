import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { installClientObservability } from './lib/observability';

installClientObservability();

registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(<App />);
