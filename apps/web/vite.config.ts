import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react(), {
 name:'krishigo-connected-build-marker',
 transformIndexHtml: { order: 'pre', handler(html) {
  if(process.env.VITE_CONNECTED_JSON_RELEASE !== '1') return html;
  if(process.env.VITE_DATA_MODE === 'api' ||
     process.env.VITE_JSON_WORKFLOWS_MODE !== 'api' ||
     process.env.VITE_JSON_API_BASE_URL !== '/krishigo/api/v1' ||
     process.env.VITE_MODULE_API_BASE_URL !== '/krishigo/api/v1' ||
     process.env.VITE_MANDI_API_BASE_URL !== '/krishigo/api/v1/mandi/daily')
   throw new Error('Connected JSON release requires same-origin protected JSON configuration');
  if(!html.includes('/src/main.tsx'))throw new Error('Connected entrypoint marker missing');
  return html.replace('/src/main.tsx','/src/main.connected.tsx').replace('</head>', '<meta name="krishigo-build" content="connected-json"></head>');
 } }
}], base:'/krishigo/', build:{ target:'es2022', cssCodeSplit:true, sourcemap:false } });
