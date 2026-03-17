import type { ClaudeOptions } from './types';

let _apiUrl: string | null = null;

function getApiUrl(): string {
  if (!_apiUrl) {
    const meta = document.querySelector('meta[name="devinspector:api-url"]');
    _apiUrl = meta?.getAttribute('content') ?? '';
  }
  return _apiUrl;
}

export async function listAnnotations(): Promise<unknown[]> {
  const res = await fetch(`${getApiUrl()}/list-annotations`);
  return (await res.json()) as unknown[];
}

export async function getAnnotation(id: string): Promise<unknown> {
  const url = `${getApiUrl()}/get-annotation?id=${encodeURIComponent(id)}`;
  const res = await fetch(url);
  return (await res.json()) as unknown;
}

export async function saveAnnotation(
  filename: string,
  content: string,
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const res = await fetch(`${getApiUrl()}/save-annotation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, content }),
  });
  return (await res.json()) as { ok: boolean; path?: string; error?: string };
}

export async function launchClaude(
  annotationId: string,
  claudeOptions?: ClaudeOptions,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await fetch(`${getApiUrl()}/launch-claude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotationId, claudeOptions }),
  });
  return (await res.json()) as {
    ok: boolean;
    message?: string;
    error?: string;
  };
}

export async function deleteAnnotations(
  ids: string[],
): Promise<{ ok: boolean; deleted?: string[]; error?: string }> {
  const res = await fetch(`${getApiUrl()}/delete-annotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  return (await res.json()) as {
    ok: boolean;
    deleted?: string[];
    error?: string;
  };
}

export async function launchClaudeBatch(
  annotationIds: string[],
  claudeOptions?: ClaudeOptions,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await fetch(`${getApiUrl()}/launch-claude-batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotationIds, claudeOptions }),
  });
  return (await res.json()) as {
    ok: boolean;
    message?: string;
    error?: string;
  };
}

export async function getSettings(): Promise<unknown> {
  const res = await fetch(`${getApiUrl()}/get-settings`);
  return (await res.json()) as unknown;
}

export async function saveSettings(
  settings: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${getApiUrl()}/save-settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return (await res.json()) as { ok: boolean; error?: string };
}
