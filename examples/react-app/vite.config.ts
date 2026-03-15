import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import devinspector from '@devinspector/vite';
import devinspectorBabel from '@devinspector/react';

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [devinspectorBabel],
      },
    }),
    devinspector(),
  ],
});
