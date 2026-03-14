import fs from 'node:fs';
import path from 'node:path';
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
      configureServer(server: {
        middlewares: {
          use: (fn: (req: unknown, res: unknown, next: () => void) => void) => void;
        };
        config: { server?: { port?: number } };
      }) {
        server.middlewares.use((req: any, res: any, next: () => void) => {
          // Handle CORS preflight
          if (req.method === 'OPTIONS' && req.url?.startsWith('/devinspector/')) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.statusCode = 204;
            res.end();
            return;
          }

          if (req.method === 'POST' && req.url === '/devinspector/save-annotation') {
            let body = '';
            req.on('data', (chunk: string) => { body += chunk; });
            req.on('end', () => {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Content-Type', 'application/json');

              try {
                const { targetDir, filename, content } = JSON.parse(body);
                if (!targetDir || !filename || !content) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ ok: false, error: 'Missing required fields: targetDir, filename, content' }));
                  return;
                }

                const sanitizedFilename = path.basename(filename);
                const filePath = path.join(targetDir, `${sanitizedFilename}.md`);

                fs.mkdirSync(targetDir, { recursive: true });
                fs.writeFileSync(filePath, content, 'utf-8');

                res.statusCode = 200;
                res.end(JSON.stringify({ ok: true, path: filePath }));
              } catch (err) {
                res.statusCode = 500;
                res.end(JSON.stringify({ ok: false, error: String(err) }));
              }
            });
            return;
          }

          next();
        });
      },
      transformIndexHtml(_html: string, ctx: { server?: { config: { server?: { port?: number } } } }) {
        const port = ctx.server?.config.server?.port ?? 5173;
        const apiUrl = `http://localhost:${port}/devinspector`;
        return [
          {
            tag: 'meta',
            attrs: {
              name: 'devinspector:project-root',
              content: projectRoot,
            },
            injectTo: 'head' as const,
          },
          {
            tag: 'meta',
            attrs: {
              name: 'devinspector:api-url',
              content: apiUrl,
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
