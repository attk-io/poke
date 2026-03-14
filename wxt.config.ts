import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'DevInspector',
    description: 'Inspect web elements and generate context-rich prompts',
    permissions: ['activeTab', 'storage'],
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
