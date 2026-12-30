import React from 'react';
import { createRoot } from 'react-dom/client';
import { logger } from '@cloudcomai/api-client';
import App from './App.jsx';
import { initializeWebBrand } from './brand.js';
import './styles.css';
import './global-theme.css';
import './web-design-system.css';
import './desktop-theme.css';

const brand = initializeWebBrand();
const rootElement = document.getElementById('root');
const root = createRoot(rootElement);
logger.info('Web application started', { environment: import.meta.env.MODE, brand: brand.id });

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
