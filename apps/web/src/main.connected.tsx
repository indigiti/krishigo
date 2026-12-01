import React from 'react';
import { createRoot } from 'react-dom/client';
import ConnectedJsonApp from './features/ConnectedJsonApp';
import './styles.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><ConnectedJsonApp /></React.StrictMode>);
