import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/paytone-one/latin-400.css';
import { createRoot } from 'react-dom/client';
import { startPwa } from './pwa';
import { App } from './ui/App';
import './ui/styles.css';

startPwa();
createRoot(document.getElementById('root')!).render(<App />);
