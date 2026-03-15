import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';

// WXT overwrites server.watch.ignored with its own values, so we need a
// plugin that appends our patterns after WXT has finished configuring Vite.
function ignoreDevinspectorDir(): Plugin {
  return {
    name: 'ignore-devinspector-dir',
    configResolved(config) {
      const watch = config.server.watch;
      if (watch) {
        const existing = Array.isArray(watch.ignored)
          ? watch.ignored
          : watch.ignored
            ? [watch.ignored]
            : [];
        watch.ignored = [...existing, '**/.devinspector/**'];
      }
    },
  };
}

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'DevInspector',
    description: 'Inspect web elements and generate context-rich prompts',
    permissions: ['activeTab', 'storage'],
    host_permissions: ['http://localhost/*'],
  },
  vite: () => ({
    plugins: [tailwindcss(), ignoreDevinspectorDir()],
  }),
  webExt: {
    startUrls: process.env.WXT_START_URL
      ? [process.env.WXT_START_URL]
      : undefined,
  },
});
