import { createUnplugin } from 'unplugin';
import babelPlugin from './babel-plugin.js';

export type PluginOptions = {
  /** Absolute path to project root. Falls back to process.cwd(). */
  projectRoot?: string;
};

const unplugin = createUnplugin((options?: PluginOptions) => {
  const projectRoot = options?.projectRoot ?? process.cwd();

  return {
    name: 'devinspector-react',
    enforce: 'pre' as const,

    // Vite-specific: inject project root meta tag and define
    vite: {
      config(_config: unknown, env: { mode: string }) {
        if (env.mode === 'production') return;
        return {
          define: {
            __DEV_PROJECT_ROOT__: JSON.stringify(projectRoot),
          },
        };
      },
      transformIndexHtml() {
        return [
          {
            tag: 'meta',
            attrs: {
              name: 'devinspector:project-root',
              content: projectRoot,
            },
            injectTo: 'head' as const,
          },
        ];
      },
    },

    // Webpack-specific: inject __DEV_PROJECT_ROOT__ via DefinePlugin
    webpack(compiler: {
      options: { mode?: string; plugins: unknown[] };
    }) {
      if (compiler.options.mode === 'production') return;
      const { DefinePlugin } = require('webpack');
      compiler.options.plugins.push(
        new DefinePlugin({
          __DEV_PROJECT_ROOT__: JSON.stringify(projectRoot),
        }),
      );
    },
  };
});

/**
 * Babel plugin reference for use in babel config.
 * Usage: react({ babel: { plugins: [[devinspector.babel, { projectRoot }]] } })
 */
const babel = babelPlugin;

export default {
  babel,
  vite: unplugin.vite,
  webpack: unplugin.webpack,
  esbuild: unplugin.esbuild,
  rollup: unplugin.rollup,
  rspack: unplugin.rspack,
};
