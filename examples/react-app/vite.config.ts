import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import poke from '@attk/poke-vite';
import pokeBabel from '@attk/poke-react';

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [pokeBabel],
      },
    }),
    poke(),
  ],
});
