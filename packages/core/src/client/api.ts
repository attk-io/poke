import type { ClaudeOptions } from './types';

let _apiUrl: string | null = null;
let _projectRoot: string | null = null;

function getApiUrl(): string {
  if (!_apiUrl) {
    const meta = document.querySelector('meta[name="devinspector:api-url"]');
    _apiUrl = meta?.getAttribute('content') ?? '';
  }
  return _apiUrl;
}

function getProjectRoot(): string {
  if (!_projectRoot) {
    const meta = document.querySelector(
      'meta[name="devinspector:project-root"]',
    );
    _projectRoot = meta?.getAttribute('content') ?? '';
  }
  return _projectRoot;
}

export function getPageConfig(): { apiUrl: string; projectRoot: string } {
  return {
    apiUrl: getApiUrl(),
    projectRoot: getProjectRoot(),
  };
}

export async function listAnnotations(): Promise<unknown[]> {
  const url = `${getApiUrl()}/list-annotations?projectRoot=${encodeURIComponent(getProjectRoot())}`;
  const res = await fetch(url);
  return (await res.json()) as unknown[];
}

export async function getAnnotation(id: string): Promise<unknown> {
  const url = `${getApiUrl()}/get-annotation?projectRoot=${encodeURIComponent(getProjectRoot())}&id=${encodeURIComponent(id)}`;
  const res = await fetch(url);
  return (await res.json()) as unknown;
}

export async function saveAnnotation(
  targetDir: string,
  filename: string,
  content: string,
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const res = await fetch(`${getApiUrl()}/save-annotation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetDir, filename, content }),
  });
  return (await res.json()) as { ok: boolean; path?: string; error?: string };
}

export async function launchClaude(
  annotationFilePath: string,
  claudeOptions?: ClaudeOptions,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await fetch(`${getApiUrl()}/launch-claude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotationFilePath, claudeOptions }),
  });
  return (await res.json()) as {
    ok: boolean;
    message?: string;
    error?: string;
  };
}

export async function getSettings(): Promise<unknown> {
  const url = `${getApiUrl()}/get-settings?projectRoot=${encodeURIComponent(getProjectRoot())}`;
  const res = await fetch(url);
  return (await res.json()) as unknown;
}

export async function saveSettings(
  settings: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${getApiUrl()}/save-settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectRoot: getProjectRoot(), settings }),
  });
  return (await res.json()) as { ok: boolean; error?: string };
}
