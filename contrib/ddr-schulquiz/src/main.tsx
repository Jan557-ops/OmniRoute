import '@fontsource/fredericka-the-great/latin-400.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/neucha/cyrillic-400.css';
import '@fontsource/neucha/latin-400.css';
import '@fontsource/old-standard-tt/latin-400.css';
import '@fontsource/old-standard-tt/latin-700.css';
import '@fontsource/pangolin/cyrillic-400.css';
import '@fontsource/pangolin/latin-400.css';
import '@fontsource/pangolin/latin-ext-400.css';
import '@fontsource/playwrite-de-sas/latin-400.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installTextures } from './stage/textures';
import './styles.css';

installTextures();
createRoot(document.getElementById('root')!).render(<App />);
