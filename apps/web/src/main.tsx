import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ConnectedJsonApp from './features/ConnectedJsonApp';
import './styles.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode>{import.meta.env.VITE_CONNECTED_JSON_RELEASE === '1' ? <ConnectedJsonApp /> : <App />}</React.StrictMode>);
