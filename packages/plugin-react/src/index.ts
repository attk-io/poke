import fs from 'node:fs';
import path from 'node:path';
import { createUnplugin } from 'unplugin';
import babelPlugin from './babel-plugin.js';

export type PluginOptions = {
  /** Absolute path to project root. Falls back to process.cwd(). */
  projectRoot?: string;
};

function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; body: string } {
  const lines = content.split('\n');
  if (lines[0]?.trim() !== '---') {
    return { frontmatter: {}, body: content };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === '---') {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) {
    return { frontmatter: {}, body: content };
  }

  const frontmatter: Record<string, unknown> = {};
  let currentKey: string | null = null;
  let currentList: string[] | null = null;
  let currentNested: Record<string, unknown> | null = null;
  let nestedKey: string | null = null;

  for (let i = 1; i < endIndex; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) continue;

    // List item (indented with "- ")
    if (/^\s+- /.test(line) && currentList !== null) {
      const value = trimmed.slice(2).trim();
      currentList.push(unquoteYaml(value));
      continue;
    }

    // Nested key: value (indented)
    if (/^\s+\S/.test(line) && currentNested !== null && nestedKey !== null) {
      const match = trimmed.match(/^([\w][\w.-]*):\s*(.*)$/);
      if (match) {
        currentNested[match[1]!] = unquoteYaml(match[2]!);
        continue;
      }
    }

    // Flush any pending list or nested object
    if (currentList !== null && currentKey !== null) {
      frontmatter[currentKey] = currentList;
      currentList = null;
      currentKey = null;
    }
    if (currentNested !== null && nestedKey !== null) {
      frontmatter[nestedKey] = currentNested;
      currentNested = null;
      nestedKey = null;
    }

    // Top-level key: value
    const match = trimmed.match(/^(\w+):\s*(.*)$/);
    if (match) {
      const key = match[1]!;
      const value = match[2]!;
      if (value === '') {
        // Could be a nested object or list — peek ahead
        const nextLine = i + 1 < endIndex ? lines[i + 1] : '';
        if (nextLine && /^\s+- /.test(nextLine)) {
          currentKey = key;
          currentList = [];
        } else if (nextLine && /^\s+[\w][\w.-]*:/.test(nextLine)) {
          nestedKey = key;
          currentNested = {};
        } else {
          frontmatter[key] = '';
        }
      } else {
        frontmatter[key] = unquoteYaml(value);
      }
    }
  }

  // Flush remaining
  if (currentList !== null && currentKey !== null) {
    frontmatter[currentKey] = currentList;
  }
  if (currentNested !== null && nestedKey !== null) {
    frontmatter[nestedKey] = currentNested;
  }

  const body = lines.slice(endIndex + 1).join('\n').trim();
  return { frontmatter, body };
}

function unquoteYaml(value: string): string {
  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
    try {
      return JSON.parse(value.startsWith("'") ? `"${value.slice(1, -1)}"` : value);
    } catch {
      return value.slice(1, -1);
    }
  }
  return value;
}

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
            res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.statusCode = 204;
            res.end();
            return;
          }

          // List annotations
          if (req.method === 'GET' && req.url?.startsWith('/devinspector/list-annotations')) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');

            try {
              const parsed = new URL(req.url, 'http://localhost');
              const root = parsed.searchParams.get('projectRoot') || '';
              if (!root) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: 'Missing projectRoot query parameter' }));
                return;
              }

              const annotationsDir = path.join(root, '.devinspector', 'annotations');
              if (!fs.existsSync(annotationsDir)) {
                res.statusCode = 200;
                res.end(JSON.stringify([]));
                return;
              }

              const files = fs.readdirSync(annotationsDir).filter((f: string) => f.endsWith('.md'));
              const results = files.map((file: string) => {
                const content = fs.readFileSync(path.join(annotationsDir, file), 'utf-8');
                const { frontmatter, body } = parseFrontmatter(content);
                const id = file.replace(/\.md$/, '');
                return { id, frontmatter, body };
              });

              res.statusCode = 200;
              res.end(JSON.stringify(results));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
            return;
          }

          // Get single annotation
          if (req.method === 'GET' && req.url?.startsWith('/devinspector/get-annotation')) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');

            try {
              const parsed = new URL(req.url, 'http://localhost');
              const root = parsed.searchParams.get('projectRoot') || '';
              const id = parsed.searchParams.get('id') || '';
              if (!root || !id) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: 'Missing projectRoot or id query parameter' }));
                return;
              }

              const sanitizedId = path.basename(id);
              const filePath = path.join(root, '.devinspector', 'annotations', `${sanitizedId}.md`);
              if (!fs.existsSync(filePath)) {
                res.statusCode = 404;
                res.end(JSON.stringify({ ok: false, error: 'Annotation not found' }));
                return;
              }

              const content = fs.readFileSync(filePath, 'utf-8');
              const { frontmatter, body } = parseFrontmatter(content);
              res.statusCode = 200;
              res.end(JSON.stringify({ id: sanitizedId, frontmatter, body }));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
            return;
          }

          // Launch Claude stub
          if (req.method === 'POST' && req.url === '/devinspector/launch-claude') {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, message: 'Not yet implemented' }));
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
      transformIndexHtml(_html: string, ctx: { server?: { config: { server?: { port?: number } }; httpServer?: { address: () => { port: number } | string | null } | null } }) {
        // Prefer the actual listening port over the configured port (handles port conflicts)
        const addr = ctx.server?.httpServer?.address();
        const port = (addr && typeof addr === 'object' ? addr.port : null)
          ?? ctx.server?.config.server?.port
          ?? 5173;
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
