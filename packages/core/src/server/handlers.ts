import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { parseFrontmatter } from './annotation-parser';
import { buildPromptFromAnnotation } from './prompt-builder';
import { launchInTerminal } from './terminal-launcher';
import defaultSettings from './default-settings.json';

type Settings = typeof defaultSettings;
type ClaudeOptions = Settings['claude'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function deepMerge<T extends Record<string, unknown>>(
  defaults: T,
  overrides: Record<string, unknown>,
): T {
  const result = { ...defaults } as Record<string, unknown>;
  for (const key of Object.keys(defaults)) {
    const defaultVal = defaults[key];
    const overrideVal = overrides[key];
    if (overrideVal === undefined) continue;
    if (isRecord(defaultVal) && isRecord(overrideVal)) {
      result[key] = deepMerge(defaultVal, overrideVal);
    } else if (typeof defaultVal === typeof overrideVal) {
      result[key] = overrideVal;
    }
  }
  return result as T;
}

function loadSettings(projectRoot: string): Settings {
  try {
    const settingsPath = path.join(
      projectRoot,
      '.devinspector',
      'settings.json',
    );
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...defaultSettings };
    return deepMerge(defaultSettings, parsed);
  } catch {
    return { ...defaultSettings };
  }
}

function writeSettings(projectRoot: string, settings: Settings): void {
  const settingsDir = path.join(projectRoot, '.devinspector');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.writeFileSync(
    path.join(settingsDir, 'settings.json'),
    JSON.stringify(settings, null, 2),
    'utf-8',
  );
}

function initSettings(projectRoot: string): void {
  const merged = loadSettings(projectRoot);
  writeSettings(projectRoot, merged);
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
export function createDevInspectorMiddleware(projectRoot: string) {
  initSettings(projectRoot);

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
        const annotationsDir = path.join(
          projectRoot,
          '.devinspector',
          'annotations',
        );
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
        const id = parsed.searchParams.get('id') || '';
        if (!id) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing id query parameter',
            }),
          );
          return;
        }

        const sanitizedId = path.basename(id);
        const filePath = path.join(
          projectRoot,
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
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const annotationId =
          typeof bodyObj.annotationId === 'string' ? bodyObj.annotationId : '';
        const claudeOptions: unknown = bodyObj.claudeOptions;
        if (!annotationId) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'Missing annotationId' }));
          return;
        }

        const sanitizedId = path.basename(annotationId);
        const annotationFilePath = path.join(
          projectRoot,
          '.devinspector',
          'annotations',
          `${sanitizedId}.md`,
        );

        if (!fs.existsSync(annotationFilePath)) {
          res.statusCode = 404;
          res.end(
            JSON.stringify({ ok: false, error: 'Annotation file not found' }),
          );
          return;
        }

        const content = fs.readFileSync(annotationFilePath, 'utf-8');
        const { frontmatter, body: annotationBody } = parseFrontmatter(content);

        const settings = loadSettings(projectRoot);
        const prompt = buildPromptFromAnnotation(
          frontmatter,
          annotationBody,
          annotationFilePath,
        );
        const effectiveClaudeOptions =
          claudeOptions && isRecord(claudeOptions)
            ? deepMerge(defaultSettings.claude, claudeOptions)
            : settings.claude;
        const flags = buildFlags(effectiveClaudeOptions);

        await launchInTerminal(projectRoot, prompt, settings.terminal, flags);
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, message: 'Launched Claude Code' }));
        return;
      }

      // Save annotation
      if (req.method === 'POST' && reqUrl === '/devinspector/save-annotation') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const filename =
          typeof bodyObj.filename === 'string' ? bodyObj.filename : '';
        const content =
          typeof bodyObj.content === 'string' ? bodyObj.content : '';
        if (!filename || !content) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing required fields: filename, content',
            }),
          );
          return;
        }

        const sanitizedFilename = path.basename(filename);
        const targetDir = path.join(
          projectRoot,
          '.devinspector',
          'annotations',
        );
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
        const settings = loadSettings(projectRoot);
        res.statusCode = 200;
        res.end(JSON.stringify({ settings }));
        return;
      }

      // Save settings
      if (req.method === 'POST' && reqUrl === '/devinspector/save-settings') {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        if (!isRecord(parsedBody)) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({ ok: false, error: 'Invalid settings payload' }),
          );
          return;
        }

        const merged = deepMerge(defaultSettings, parsedBody);
        writeSettings(projectRoot, merged);

        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // Delete annotations
      if (
        req.method === 'POST' &&
        reqUrl === '/devinspector/delete-annotations'
      ) {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const ids = Array.isArray(bodyObj.ids) ? bodyObj.ids : [];
        if (ids.length === 0) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({ ok: false, error: 'Missing or empty ids array' }),
          );
          return;
        }

        const annotationsDir = path.join(
          projectRoot,
          '.devinspector',
          'annotations',
        );
        const deleted: string[] = [];
        for (const rawId of ids) {
          if (typeof rawId !== 'string') continue;
          const sanitizedId = path.basename(rawId);
          const filePath = path.join(annotationsDir, `${sanitizedId}.md`);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            deleted.push(sanitizedId);
          }
        }

        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, deleted }));
        return;
      }

      // Batch launch Claude
      if (
        req.method === 'POST' &&
        reqUrl === '/devinspector/launch-claude-batch'
      ) {
        const rawBody = await readBody(req);
        const parsedBody: unknown = JSON.parse(rawBody);
        const bodyObj = isRecord(parsedBody) ? parsedBody : {};
        const annotationIds = Array.isArray(bodyObj.annotationIds)
          ? bodyObj.annotationIds
          : [];
        const claudeOptions: unknown = bodyObj.claudeOptions;

        if (annotationIds.length === 0) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Missing or empty annotationIds array',
            }),
          );
          return;
        }

        const annotationsDir = path.join(
          projectRoot,
          '.devinspector',
          'annotations',
        );
        const promptParts: string[] = [];

        for (const rawId of annotationIds) {
          if (typeof rawId !== 'string') continue;
          const sanitizedId = path.basename(rawId);
          const filePath = path.join(annotationsDir, `${sanitizedId}.md`);
          if (!fs.existsSync(filePath)) continue;

          const content = fs.readFileSync(filePath, 'utf-8');
          const { frontmatter, body: annotationBody } =
            parseFrontmatter(content);
          const prompt = buildPromptFromAnnotation(
            frontmatter,
            annotationBody,
            filePath,
          );
          promptParts.push(`---\n\nAnnotation: ${sanitizedId}\n\n${prompt}`);
        }

        if (promptParts.length === 0) {
          res.statusCode = 404;
          res.end(
            JSON.stringify({
              ok: false,
              error: 'No valid annotations found',
            }),
          );
          return;
        }

        const combinedPrompt = promptParts.join('\n\n');
        const settings = loadSettings(projectRoot);
        const effectiveClaudeOptions =
          claudeOptions && isRecord(claudeOptions)
            ? deepMerge(defaultSettings.claude, claudeOptions)
            : settings.claude;
        const flags = buildFlags(effectiveClaudeOptions);

        await launchInTerminal(
          projectRoot,
          combinedPrompt,
          settings.terminal,
          flags,
        );
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            ok: true,
            message: `Launched Claude Code with ${promptParts.length} annotations`,
          }),
        );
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
