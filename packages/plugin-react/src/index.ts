import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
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

function escapeForShell(str: string): string {
  return str.replace(/'/g, "'\\''");
}

function escapeForAppleScript(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

type ClaudeOptions = {
  model: string;
  continue: boolean;
  dangerouslySkipPermissions: boolean;
  resume: { enabled: boolean; sessionId: string };
  worktree: { enabled: boolean; name: string };
  claudeFlags: string;
};

const CLAUDE_DEFAULTS: ClaudeOptions = {
  model: '',
  continue: false,
  dangerouslySkipPermissions: false,
  resume: { enabled: false, sessionId: '' },
  worktree: { enabled: false, name: '' },
  claudeFlags: '',
};

const SETTINGS_DEFAULTS = {
  terminal: '/Applications/Terminal.app',
  claude: { ...CLAUDE_DEFAULTS },
};

function parseClaudeOptions(raw: unknown): ClaudeOptions {
  if (typeof raw !== 'object' || raw === null) return { ...CLAUDE_DEFAULTS };
  const obj = raw as Record<string, unknown>;
  return {
    model: typeof obj.model === 'string' ? obj.model : CLAUDE_DEFAULTS.model,
    continue: obj.continue === true,
    dangerouslySkipPermissions: obj.dangerouslySkipPermissions === true,
    resume:
      typeof obj.resume === 'object' && obj.resume !== null
        ? {
            enabled: (obj.resume as Record<string, unknown>).enabled === true,
            sessionId:
              typeof (obj.resume as Record<string, unknown>).sessionId === 'string'
                ? ((obj.resume as Record<string, unknown>).sessionId as string)
                : CLAUDE_DEFAULTS.resume.sessionId,
          }
        : { ...CLAUDE_DEFAULTS.resume },
    worktree:
      typeof obj.worktree === 'object' && obj.worktree !== null
        ? {
            enabled: (obj.worktree as Record<string, unknown>).enabled === true,
            name:
              typeof (obj.worktree as Record<string, unknown>).name === 'string'
                ? ((obj.worktree as Record<string, unknown>).name as string)
                : CLAUDE_DEFAULTS.worktree.name,
          }
        : { ...CLAUDE_DEFAULTS.worktree },
    claudeFlags:
      typeof obj.claudeFlags === 'string' ? obj.claudeFlags : CLAUDE_DEFAULTS.claudeFlags,
  };
}

function loadSettings(projectRoot: string): { terminal: string; claude: ClaudeOptions } {
  try {
    const settingsPath = path.join(projectRoot, '.devinspector', 'settings.json');
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      terminal: typeof parsed.terminal === 'string' && parsed.terminal
        ? parsed.terminal
        : SETTINGS_DEFAULTS.terminal,
      claude: parseClaudeOptions(parsed.claude),
    };
  } catch {
    return { terminal: SETTINGS_DEFAULTS.terminal, claude: { ...CLAUDE_DEFAULTS } };
  }
}

function buildFlags(options: ClaudeOptions): string {
  const parts: string[] = [];

  if (options.model) {
    parts.push(`--model ${options.model}`);
  }
  if (options.continue) {
    parts.push('--continue');
  }
  if (options.dangerouslySkipPermissions) {
    parts.push('--dangerously-skip-permissions');
  }
  if (options.resume.enabled && options.resume.sessionId.trim()) {
    parts.push(`--resume ${options.resume.sessionId.trim()}`);
  }
  if (options.worktree.enabled) {
    const name = options.worktree.name.trim();
    parts.push(name ? `--worktree ${name}` : '--worktree');
  }
  if (options.claudeFlags.trim()) {
    parts.push(options.claudeFlags.trim());
  }

  return parts.join(' ');
}

function buildPromptFromAnnotation(
  frontmatter: Record<string, unknown>,
  body: string,
  annotationFilePath: string,
): string {
  const disabled = Array.isArray(frontmatter.disabled_fields)
    ? (frontmatter.disabled_fields as string[])
    : [];
  const isEnabled = (field: string) => !disabled.includes(field);

  const source = (frontmatter.source as Record<string, unknown>) || {};
  const lines: string[] = [
    'The following is a dev annotation captured from the app.',
    '',
  ];

  if (frontmatter.type) lines.push(`- Type: ${frontmatter.type}`);
  if (source.file) lines.push(`- Source: ${source.file}${source.line ? ':' + source.line : ''}`);
  if (source.component) lines.push(`- Component: ${source.component}`);
  if (frontmatter.tag_name) lines.push(`- Element: <${frontmatter.tag_name}>`);
  if (frontmatter.selector) lines.push(`- Selector: ${frontmatter.selector}`);

  if (isEnabled('ancestors') && Array.isArray(frontmatter.ancestors)) {
    lines.push(`- Ancestors: ${(frontmatter.ancestors as string[]).join(' > ')}`);
  }
  if (isEnabled('siblings')) {
    const parts: string[] = [];
    if (frontmatter.previous_sibling) parts.push(`prev=${frontmatter.previous_sibling}`);
    if (frontmatter.next_sibling) parts.push(`next=${frontmatter.next_sibling}`);
    if (parts.length) lines.push(`- Siblings: ${parts.join(', ')}`);
  }
  if (isEnabled('attributes') && frontmatter.attributes) {
    const attrs = frontmatter.attributes as Record<string, unknown>;
    const pairs = Object.entries(attrs).map(([k, v]) => `${k}=${v}`).join(', ');
    if (pairs) lines.push(`- Attributes: ${pairs}`);
  }
  if (isEnabled('textContent') && frontmatter.text_content) {
    lines.push(`- Text Content: ${frontmatter.text_content}`);
  }
  if (isEnabled('outerHTML') && frontmatter.outer_html) {
    lines.push(`- outerHTML: ${frontmatter.outer_html}`);
  }

  const prompt = body.replace(/<!--\s*Developer Notes\s*-->/g, '').trim();
  if (prompt) {
    lines.push('', "The user's request:", prompt);
  }

  lines.push(
    '',
    'When you have completed this task, update the annotation file at',
    annotationFilePath,
    'by changing `status: open` to `status: complete` in the frontmatter.',
  );

  return lines.join('\n');
}

function launchInTerminal(
  workDir: string,
  prompt: string,
  terminal: string,
  flags: string,
): Promise<void> {
  const claude = flags ? `claude ${flags}` : 'claude';
  const shellCmd = `cd '${escapeForShell(workDir)}' && echo '${escapeForShell(prompt)}' | ${claude}`;
  const escapedCmd = escapeForAppleScript(shellCmd);

  const appName = path.basename(terminal, '.app');

  let script: string;
  if (appName.toLowerCase() === 'iterm') {
    script = [
      'tell application "iTerm"',
      '  activate',
      '  tell current window',
      '    create tab with default profile',
      '    tell current session',
      `      write text "${escapedCmd}"`,
      '    end tell',
      '  end tell',
      'end tell',
    ].join('\n');
  } else if (appName.toLowerCase() === 'terminal') {
    script = [
      'tell application "Terminal"',
      '  activate',
      `  do script "${escapedCmd}"`,
      'end tell',
    ].join('\n');
  } else {
    // Generic fallback: activate the app and use System Events to type the command
    const escapedAppName = escapeForAppleScript(appName);
    script = [
      `tell application "${escapedAppName}"`,
      '  activate',
      'end tell',
      'delay 0.5',
      'tell application "System Events"',
      `  keystroke "${escapedCmd}"`,
      '  key code 36',
      'end tell',
    ].join('\n');
  }

  return new Promise((resolve, reject) => {
    execFile('osascript', ['-e', script], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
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

          // Launch Claude
          if (req.method === 'POST' && req.url === '/devinspector/launch-claude') {
            let body = '';
            req.on('data', (chunk: string) => { body += chunk; });
            req.on('end', () => {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Content-Type', 'application/json');

              try {
                const { annotationFilePath, claudeOptions } = JSON.parse(body);
                if (!annotationFilePath) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ ok: false, error: 'Missing annotationFilePath' }));
                  return;
                }

                if (!fs.existsSync(annotationFilePath)) {
                  res.statusCode = 404;
                  res.end(JSON.stringify({ ok: false, error: 'Annotation file not found' }));
                  return;
                }

                const content = fs.readFileSync(annotationFilePath, 'utf-8');
                const { frontmatter, body: annotationBody } = parseFrontmatter(content);

                const source = (frontmatter.source as Record<string, unknown>) || {};
                const workDir = (source.project_root as string) || path.dirname(annotationFilePath);

                const settings = loadSettings(workDir);
                const prompt = buildPromptFromAnnotation(frontmatter, annotationBody, annotationFilePath);
                const effectiveOptions = claudeOptions
                  ? parseClaudeOptions(claudeOptions)
                  : settings.claude;
                const flags = buildFlags(effectiveOptions);

                launchInTerminal(workDir, prompt, settings.terminal, flags)
                  .then(() => {
                    res.statusCode = 200;
                    res.end(JSON.stringify({ ok: true, message: 'Launched Claude Code' }));
                  })
                  .catch((err) => {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ ok: false, error: String(err) }));
                  });
              } catch (err) {
                res.statusCode = 500;
                res.end(JSON.stringify({ ok: false, error: String(err) }));
              }
            });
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

          // Get settings
          if (req.method === 'GET' && req.url?.startsWith('/devinspector/get-settings')) {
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

              const settings = loadSettings(root);
              res.statusCode = 200;
              res.end(JSON.stringify({ settings, defaults: SETTINGS_DEFAULTS }));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
            return;
          }

          // Save settings
          if (req.method === 'POST' && req.url === '/devinspector/save-settings') {
            let body = '';
            req.on('data', (chunk: string) => { body += chunk; });
            req.on('end', () => {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Content-Type', 'application/json');

              try {
                const { projectRoot: root, settings } = JSON.parse(body);
                if (!root || !settings) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ ok: false, error: 'Missing projectRoot or settings' }));
                  return;
                }

                const settingsDir = path.join(root, '.devinspector');
                fs.mkdirSync(settingsDir, { recursive: true });
                const settingsPath = path.join(settingsDir, 'settings.json');
                fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');

                res.statusCode = 200;
                res.end(JSON.stringify({ ok: true }));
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
