import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';

export type DevinspectorOptions = {
  /** Absolute path to project root. Falls back to process.cwd(). */
  projectRoot?: string;
};

const VIRTUAL_MODULE_ID = '/@devinspector/client';
const VIRTUAL_CSS_ID = '/@devinspector/client.css';

function findCoreCssPath(): string | null {
  // Walk up from cwd looking for node_modules/@devinspector/core/dist/client.css
  // This handles both hoisted (root) and nested node_modules layouts
  let dir = process.cwd();
  const root = path.parse(dir).root;
  while (dir !== root) {
    const candidate = path.join(
      dir,
      'node_modules',
      '@devinspector',
      'core',
      'dist',
      'client.css',
    );
    if (fs.existsSync(candidate)) return candidate;
    dir = path.dirname(dir);
  }
  return null;
}

export default function devinspector(options?: DevinspectorOptions): Plugin {
  const projectRoot = options?.projectRoot ?? process.cwd();
  let isProduction = false;

  return {
    name: 'devinspector',
    enforce: 'pre',

    config(_config, env) {
      isProduction = env.mode === 'production' || env.command === 'build';

      // Ensure all packages (including @base-ui-components/react inside
      // @devinspector/core) resolve to the host app's single copy of React.
      return {
        resolve: {
          dedupe: [
            'react',
            'react-dom',
            'react/jsx-runtime',
            'react/jsx-dev-runtime',
          ],
        },
      };
    },

    configureServer(server: ViteDevServer) {
      if (isProduction) return;

      // Serve pre-built CSS from @devinspector/core/dist/client.css
      server.middlewares.use(
        (req: IncomingMessage, res: ServerResponse, next: () => void) => {
          if (req.url === VIRTUAL_CSS_ID) {
            res.setHeader('Content-Type', 'text/css');
            const cssPath = findCoreCssPath();
            if (cssPath) {
              res.statusCode = 200;
              res.end(fs.readFileSync(cssPath, 'utf-8'));
            } else {
              res.statusCode = 200;
              res.end(
                '/* @devinspector/core CSS not built yet — run: bun run --filter @devinspector/core build:css */',
              );
            }
            return;
          }
          next();
        },
      );

      const middleware = createDevInspectorMiddleware(projectRoot);
      server.middlewares.use(
        (req: IncomingMessage, res: ServerResponse, next: () => void) => {
          void middleware(req, res, next);
        },
      );
    },

    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) {
        return id;
      }
    },

    load(id) {
      if (id === VIRTUAL_MODULE_ID) {
        if (isProduction) {
          return 'export default {}';
        }
        return `import '@devinspector/core/client';`;
      }
    },

    transformIndexHtml(_html, ctx) {
      if (isProduction) return [];

      const server = ctx.server;
      const addr = server?.httpServer?.address();
      const port =
        (addr && typeof addr === 'object' ? addr.port : null) ??
        server?.config.server?.port ??
        5173;
      const apiUrl = `http://localhost:${String(port)}/devinspector`;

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
        {
          tag: 'script',
          attrs: {
            type: 'module',
            src: VIRTUAL_MODULE_ID,
          },
          injectTo: 'head' as const,
        },
      ];
    },
  };
}

// =============================================================================
// Server-side middleware (runs in Node.js, not through Vite's transform pipeline)
// =============================================================================

function parseFrontmatter(content: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  const lines = content.split('\n');
  if (lines[0]?.trim() !== '---') return { frontmatter: {}, body: content };

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === '---') {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) return { frontmatter: {}, body: content };

  const frontmatter: Record<string, unknown> = {};
  let currentKey: string | null = null;
  let currentList: string[] | null = null;
  let currentNested: Record<string, unknown> | null = null;
  let nestedKey: string | null = null;

  for (let i = 1; i < endIndex; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^\s+- /.test(line) && currentList !== null) {
      currentList.push(unquoteYaml(trimmed.slice(2).trim()));
      continue;
    }
    if (/^\s+\S/.test(line) && currentNested !== null && nestedKey !== null) {
      const match = trimmed.match(/^([\w][\w.-]*):\s*(.*)$/);
      if (match) {
        const nKey = match[1];
        const nVal = match[2];
        if (nKey !== undefined && nVal !== undefined) {
          currentNested[nKey] = unquoteYaml(nVal);
        }
        continue;
      }
    }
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

    const match = trimmed.match(/^(\w+):\s*(.*)$/);
    if (match) {
      const key = match[1];
      const value = match[2];
      if (key === undefined || value === undefined) continue;
      if (value === '') {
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
  if (currentList !== null && currentKey !== null)
    frontmatter[currentKey] = currentList;
  if (currentNested !== null && nestedKey !== null)
    frontmatter[nestedKey] = currentNested;

  return {
    frontmatter,
    body: lines
      .slice(endIndex + 1)
      .join('\n')
      .trim(),
  };
}

function unquoteYaml(value: string): string {
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    try {
      const parsed: unknown = JSON.parse(
        value.startsWith("'") ? `"${value.slice(1, -1)}"` : value,
      );
      return typeof parsed === 'string' ? parsed : value.slice(1, -1);
    } catch {
      return value.slice(1, -1);
    }
  }
  return value;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseClaudeOptions(raw: unknown): ClaudeOptions {
  if (!isRecord(raw)) return { ...CLAUDE_DEFAULTS };
  const obj = raw;
  let resume = { ...CLAUDE_DEFAULTS.resume };
  if (isRecord(obj.resume)) {
    resume = {
      enabled: obj.resume.enabled === true,
      sessionId:
        typeof obj.resume.sessionId === 'string' ? obj.resume.sessionId : '',
    };
  }
  let worktree = { ...CLAUDE_DEFAULTS.worktree };
  if (isRecord(obj.worktree)) {
    worktree = {
      enabled: obj.worktree.enabled === true,
      name: typeof obj.worktree.name === 'string' ? obj.worktree.name : '',
    };
  }
  return {
    model: typeof obj.model === 'string' ? obj.model : CLAUDE_DEFAULTS.model,
    continue: obj.continue === true,
    dangerouslySkipPermissions: obj.dangerouslySkipPermissions === true,
    resume,
    worktree,
    claudeFlags:
      typeof obj.claudeFlags === 'string'
        ? obj.claudeFlags
        : CLAUDE_DEFAULTS.claudeFlags,
  };
}

function loadSettings(root: string): {
  terminal: string;
  claude: ClaudeOptions;
} {
  try {
    const raw = fs.readFileSync(
      path.join(root, '.devinspector', 'settings.json'),
      'utf-8',
    );
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return {
        terminal: SETTINGS_DEFAULTS.terminal,
        claude: { ...CLAUDE_DEFAULTS },
      };
    }
    return {
      terminal:
        typeof parsed.terminal === 'string' && parsed.terminal
          ? parsed.terminal
          : SETTINGS_DEFAULTS.terminal,
      claude: parseClaudeOptions(parsed.claude),
    };
  } catch {
    return {
      terminal: SETTINGS_DEFAULTS.terminal,
      claude: { ...CLAUDE_DEFAULTS },
    };
  }
}

function buildFlags(options: ClaudeOptions): string {
  const parts: string[] = [];
  if (options.model) parts.push(`--model ${options.model}`);
  if (options.continue) parts.push('--continue');
  if (options.dangerouslySkipPermissions)
    parts.push('--dangerously-skip-permissions');
  if (options.resume.enabled && options.resume.sessionId.trim())
    parts.push(`--resume ${options.resume.sessionId.trim()}`);
  if (options.worktree.enabled) {
    const name = options.worktree.name.trim();
    parts.push(name ? `--worktree ${name}` : '--worktree');
  }
  if (options.claudeFlags.trim()) parts.push(options.claudeFlags.trim());
  return parts.join(' ');
}

function toStr(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return '';
}

function buildPromptFromAnnotation(
  frontmatter: Record<string, unknown>,
  body: string,
  annotationFilePath: string,
): string {
  const disabled = Array.isArray(frontmatter.disabled_fields)
    ? frontmatter.disabled_fields.filter(
        (v): v is string => typeof v === 'string',
      )
    : [];
  const isEnabled = (field: string) => !disabled.includes(field);
  const source = isRecord(frontmatter.source) ? frontmatter.source : {};
  const lines: string[] = [
    'The following is a dev annotation captured from the app.',
    '',
  ];

  const fmType = toStr(frontmatter.type);
  const srcFile = toStr(source.file);
  const srcLine = toStr(source.line);
  const srcComponent = toStr(source.component);
  const tagName = toStr(frontmatter.tag_name);
  const selector = toStr(frontmatter.selector);

  if (fmType) lines.push(`- Type: ${fmType}`);
  if (srcFile)
    lines.push(`- Source: ${srcFile}${srcLine ? ':' + srcLine : ''}`);
  if (srcComponent) lines.push(`- Component: ${srcComponent}`);
  if (tagName) lines.push(`- Element: <${tagName}>`);
  if (selector) lines.push(`- Selector: ${selector}`);
  if (isEnabled('ancestors') && Array.isArray(frontmatter.ancestors))
    lines.push(
      `- Ancestors: ${frontmatter.ancestors.map((v) => toStr(v)).join(' > ')}`,
    );
  if (isEnabled('siblings')) {
    const parts: string[] = [];
    const prevSibling = toStr(frontmatter.previous_sibling);
    const nextSibling = toStr(frontmatter.next_sibling);
    if (prevSibling) parts.push(`prev=${prevSibling}`);
    if (nextSibling) parts.push(`next=${nextSibling}`);
    if (parts.length) lines.push(`- Siblings: ${parts.join(', ')}`);
  }
  if (isEnabled('attributes') && frontmatter.attributes) {
    const attrs = isRecord(frontmatter.attributes)
      ? frontmatter.attributes
      : {};
    const pairs = Object.entries(attrs)
      .map(([k, v]) => `${k}=${toStr(v)}`)
      .join(', ');
    if (pairs) lines.push(`- Attributes: ${pairs}`);
  }
  const textContent = toStr(frontmatter.text_content);
  if (isEnabled('textContent') && textContent)
    lines.push(`- Text Content: ${textContent}`);
  const outerHtml = toStr(frontmatter.outer_html);
  if (isEnabled('outerHTML') && outerHtml)
    lines.push(`- outerHTML: ${outerHtml}`);
  const prompt = body.replace(/<!--\s*Developer Notes\s*-->/g, '').trim();
  if (prompt) lines.push('', "The user's request:", prompt);
  lines.push(
    '',
    'When you have completed this task, update the annotation file at',
    annotationFilePath,
    'by changing `status: open` to `status: complete` in the frontmatter.',
  );
  return lines.join('\n');
}

function escapeForShell(str: string): string {
  return str.replace(/'/g, "'\\''");
}
function escapeForAppleScript(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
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
    const escaped = escapeForAppleScript(appName);
    script = [
      `tell application "${escaped}"`,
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
      if (err) {
        reject(new Error(err.message));
      } else {
        resolve();
      }
    });
  });
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
    });
    req.on('end', () => resolve(body));
  });
}

function createDevInspectorMiddleware(_projectRoot: string) {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const reqUrl = req.url;
    if (!reqUrl?.startsWith('/devinspector/')) {
      next();
      return;
    }

    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.statusCode = 204;
      res.end();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');

    try {
      if (
        req.method === 'GET' &&
        reqUrl.startsWith('/devinspector/list-annotations')
      ) {
        const parsed = new URL(reqUrl, 'http://localhost');
        const root = parsed.searchParams.get('projectRoot') || '';
        if (!root) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Missing projectRoot' }));
          return;
        }
        const dir = path.join(root, '.devinspector', 'annotations');
        if (!fs.existsSync(dir)) {
          res.statusCode = 200;
          res.end(JSON.stringify([]));
          return;
        }
        const files = fs
          .readdirSync(dir)
          .filter((f: string) => f.endsWith('.md'));
        const results = files.map((file: string) => {
          const content = fs.readFileSync(path.join(dir, file), 'utf-8');
          const { frontmatter, body } = parseFrontmatter(content);
          return { id: file.replace(/\.md$/, ''), frontmatter, body };
        });
        res.statusCode = 200;
        res.end(JSON.stringify(results));
        return;
      }

      if (
        req.method === 'GET' &&
        reqUrl.startsWith('/devinspector/get-annotation')
      ) {
        const parsed = new URL(reqUrl, 'http://localhost');
        const root = parsed.searchParams.get('projectRoot') || '';
        const id = parsed.searchParams.get('id') || '';
        if (!root || !id) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({ ok: false, error: 'Missing projectRoot or id' }),
          );
          return;
        }
        const filePath = path.join(
          root,
          '.devinspector',
          'annotations',
          `${path.basename(id)}.md`,
        );
        if (!fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false, error: 'Not found' }));
          return;
        }
        const content = fs.readFileSync(filePath, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(content);
        res.statusCode = 200;
        res.end(JSON.stringify({ id: path.basename(id), frontmatter, body }));
        return;
      }

      if (req.method === 'POST' && reqUrl === '/devinspector/launch-claude') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const annotationFilePath =
          typeof bodyObj.annotationFilePath === 'string'
            ? bodyObj.annotationFilePath
            : '';
        const claudeOptions: unknown = bodyObj.claudeOptions;
        if (!annotationFilePath) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({ ok: false, error: 'Missing annotationFilePath' }),
          );
          return;
        }
        if (!fs.existsSync(annotationFilePath)) {
          res.statusCode = 404;
          res.end(
            JSON.stringify({ ok: false, error: 'Annotation file not found' }),
          );
          return;
        }
        const content = fs.readFileSync(annotationFilePath, 'utf-8');
        const { frontmatter, body: annotationBody } = parseFrontmatter(content);
        const source = isRecord(frontmatter.source) ? frontmatter.source : {};
        const workDir =
          typeof source.project_root === 'string'
            ? source.project_root
            : path.dirname(annotationFilePath);
        const settings = loadSettings(workDir);
        const prompt = buildPromptFromAnnotation(
          frontmatter,
          annotationBody,
          annotationFilePath,
        );
        const effectiveOptions = claudeOptions
          ? parseClaudeOptions(claudeOptions)
          : settings.claude;
        const flags = buildFlags(effectiveOptions);
        await launchInTerminal(workDir, prompt, settings.terminal, flags);
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, message: 'Launched Claude Code' }));
        return;
      }

      if (req.method === 'POST' && reqUrl === '/devinspector/save-annotation') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const targetDir =
          typeof bodyObj.targetDir === 'string' ? bodyObj.targetDir : '';
        const filename =
          typeof bodyObj.filename === 'string' ? bodyObj.filename : '';
        const content =
          typeof bodyObj.content === 'string' ? bodyObj.content : '';
        if (!targetDir || !filename || !content) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Missing fields' }));
          return;
        }
        const filePath = path.join(targetDir, `${path.basename(filename)}.md`);
        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(filePath, content, 'utf-8');
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, path: filePath }));
        return;
      }

      if (
        req.method === 'GET' &&
        reqUrl.startsWith('/devinspector/get-settings')
      ) {
        const parsed = new URL(reqUrl, 'http://localhost');
        const root = parsed.searchParams.get('projectRoot') || '';
        if (!root) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Missing projectRoot' }));
          return;
        }
        const settings = loadSettings(root);
        res.statusCode = 200;
        res.end(JSON.stringify({ settings, defaults: SETTINGS_DEFAULTS }));
        return;
      }

      if (req.method === 'POST' && reqUrl === '/devinspector/save-settings') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const root =
          typeof bodyObj.projectRoot === 'string' ? bodyObj.projectRoot : '';
        const settings: unknown = bodyObj.settings;
        if (!root || !settings) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing projectRoot or settings',
            }),
          );
          return;
        }
        const settingsDir = path.join(root, '.devinspector');
        fs.mkdirSync(settingsDir, { recursive: true });
        fs.writeFileSync(
          path.join(settingsDir, 'settings.json'),
          JSON.stringify(settings, null, 2),
          'utf-8',
        );
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      next();
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ ok: false, error: String(err) }));
    }
  };
}
