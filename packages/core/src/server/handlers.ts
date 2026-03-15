import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { parseFrontmatter } from './annotation-parser';
import { buildPromptFromAnnotation } from './prompt-builder';
import { launchInTerminal } from './terminal-launcher';

export type ClaudeOptions = {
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
              typeof (obj.resume as Record<string, unknown>).sessionId ===
              'string'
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
      typeof obj.claudeFlags === 'string'
        ? obj.claudeFlags
        : CLAUDE_DEFAULTS.claudeFlags,
  };
}

function loadSettings(projectRoot: string): {
  terminal: string;
  claude: ClaudeOptions;
} {
  try {
    const settingsPath = path.join(
      projectRoot,
      '.devinspector',
      'settings.json',
    );
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    const parsedObj =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    return {
      terminal:
        typeof parsedObj.terminal === 'string' && parsedObj.terminal
          ? parsedObj.terminal
          : SETTINGS_DEFAULTS.terminal,
      claude: parseClaudeOptions(parsedObj.claude),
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

// Helper to read JSON body from a request
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
    });
    req.on('end', () => resolve(body));
  });
}

/**
 * Creates a Connect-compatible middleware that handles all DevInspector API routes.
 */
export function createDevInspectorMiddleware(_projectRoot: string) {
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

    // Handle CORS preflight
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
      // List annotations
      if (
        req.method === 'GET' &&
        reqUrl.startsWith('/devinspector/list-annotations')
      ) {
        const parsed = new URL(reqUrl, 'http://localhost');
        const root = parsed.searchParams.get('projectRoot') || '';
        if (!root) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing projectRoot query parameter',
            }),
          );
          return;
        }

        const annotationsDir = path.join(root, '.devinspector', 'annotations');
        if (!fs.existsSync(annotationsDir)) {
          res.statusCode = 200;
          res.end(JSON.stringify([]));
          return;
        }

        const files = fs
          .readdirSync(annotationsDir)
          .filter((f: string) => f.endsWith('.md'));
        const results = files.map((file: string) => {
          const content = fs.readFileSync(
            path.join(annotationsDir, file),
            'utf-8',
          );
          const { frontmatter, body } = parseFrontmatter(content);
          const id = file.replace(/\.md$/, '');
          return { id, frontmatter, body };
        });

        res.statusCode = 200;
        res.end(JSON.stringify(results));
        return;
      }

      // Get single annotation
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
            JSON.stringify({
              ok: false,
              error: 'Missing projectRoot or id query parameter',
            }),
          );
          return;
        }

        const sanitizedId = path.basename(id);
        const filePath = path.join(
          root,
          '.devinspector',
          'annotations',
          `${sanitizedId}.md`,
        );
        if (!fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false, error: 'Annotation not found' }));
          return;
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(content);
        res.statusCode = 200;
        res.end(JSON.stringify({ id: sanitizedId, frontmatter, body }));
        return;
      }

      // Launch Claude
      if (req.method === 'POST' && reqUrl === '/devinspector/launch-claude') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj =
          typeof parsedBody === 'object' && parsedBody !== null
            ? (parsedBody as Record<string, unknown>)
            : {};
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

        const source = (frontmatter.source as Record<string, unknown>) || {};
        const workDir =
          (source.project_root as string) || path.dirname(annotationFilePath);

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

      // Save annotation
      if (req.method === 'POST' && reqUrl === '/devinspector/save-annotation') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj =
          typeof parsedBody === 'object' && parsedBody !== null
            ? (parsedBody as Record<string, unknown>)
            : {};
        const targetDir =
          typeof bodyObj.targetDir === 'string' ? bodyObj.targetDir : '';
        const filename =
          typeof bodyObj.filename === 'string' ? bodyObj.filename : '';
        const content =
          typeof bodyObj.content === 'string' ? bodyObj.content : '';
        if (!targetDir || !filename || !content) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing required fields: targetDir, filename, content',
            }),
          );
          return;
        }

        const sanitizedFilename = path.basename(filename);
        const filePath = path.join(targetDir, `${sanitizedFilename}.md`);

        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(filePath, content, 'utf-8');

        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, path: filePath }));
        return;
      }

      // Get settings
      if (
        req.method === 'GET' &&
        reqUrl.startsWith('/devinspector/get-settings')
      ) {
        const parsed = new URL(reqUrl, 'http://localhost');
        const root = parsed.searchParams.get('projectRoot') || '';
        if (!root) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing projectRoot query parameter',
            }),
          );
          return;
        }

        const settings = loadSettings(root);
        res.statusCode = 200;
        res.end(JSON.stringify({ settings, defaults: SETTINGS_DEFAULTS }));
        return;
      }

      // Save settings
      if (req.method === 'POST' && reqUrl === '/devinspector/save-settings') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj =
          typeof parsedBody === 'object' && parsedBody !== null
            ? (parsedBody as Record<string, unknown>)
            : {};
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
        const settingsPath = path.join(settingsDir, 'settings.json');
        fs.writeFileSync(
          settingsPath,
          JSON.stringify(settings, null, 2),
          'utf-8',
        );

        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // Unknown devinspector route
      next();
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ ok: false, error: String(err) }));
    }
  };
}
