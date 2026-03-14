import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import devinspector from '@devinspector/plugin-react';

export default defineConfig({
  plugins: [
    react({ babel: { plugins: [devinspector.babel] } }),
    devinspector.vite(),
  ],
});
