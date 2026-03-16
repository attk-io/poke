import type { CapturedElement } from './types';
import { buildUniqueSelector } from './lib/build-unique-selector';
import { getSourceLocation } from './lib/get-source-location';

let overlay: HTMLDivElement | null = null;
let active = false;
let onCaptureCallback: ((element: CapturedElement) => void) | null = null;
let onCancelCallback: (() => void) | null = null;

function createOverlay(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = '__devinspector-overlay';
  el.style.cssText = `
    position: fixed;
    pointer-events: none;
    z-index: 2147483647;
    border: 2px solid oklch(0.55 0.15 230);
    background-color: oklch(0.55 0.15 230 / 0.1);
    border-radius: 2px;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    display: none;
    transition: top 0.05s, left 0.05s, width 0.05s, height 0.05s;
  `;
  document.documentElement.appendChild(el);
  return el;
}

function onMouseMove(e: MouseEvent) {
  if (!overlay) return;
  overlay.style.display = 'none';
  const el = document.elementFromPoint(e.clientX, e.clientY);
  overlay.style.display = 'block';

  if (el && !isDevinspectorElement(el)) {
    const rect = el.getBoundingClientRect();
    overlay.style.top = `${rect.top}px`;
    overlay.style.left = `${rect.left}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;
  }
}

function onClick(e: MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  if (!overlay) return;
  overlay.style.display = 'none';
  const el = document.elementFromPoint(e.clientX, e.clientY);
  overlay.style.display = 'block';

  if (el && !isDevinspectorElement(el)) {
    const data = captureElement(el);
    onCaptureCallback?.(data);
  }

  deactivate();
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    const savedCancel = onCancelCallback;
    deactivate();
    savedCancel?.();
  }
}

function isDevinspectorElement(el: Element): boolean {
  let current: Element | null = el;
  while (current) {
    if (current.id === '__devinspector-root') return true;
    if (current.id === '__devinspector-overlay') return true;
    current = current.parentElement;
  }
  return false;
}

function captureElement(el: Element): CapturedElement {
  const rect = el.getBoundingClientRect();
  const attrs: Record<string, string> = {};
  for (const attr of el.attributes) {
    attrs[attr.name] = attr.value;
  }

  const ancestors: { tagName: string; classList: string[] }[] = [];
  let parent = el.parentElement;
  let depth = 0;
  while (parent && depth < 3) {
    ancestors.push({
      tagName: parent.tagName,
      classList: Array.from(parent.classList),
    });
    parent = parent.parentElement;
    depth++;
  }

  const prevEl = el.previousElementSibling;
  const nextEl = el.nextElementSibling;

  const sourceLocation = getSourceLocation(el) ?? undefined;
  const selector = buildUniqueSelector(el);

  return {
    tagName: el.tagName,
    id: el.id,
    className:
      typeof el.className === 'string'
        ? el.className
        : el.getAttribute('class') || '',
    classList: Array.from(el.classList),
    attributes: attrs,
    textContent: (el.textContent || '').trim().slice(0, 200),
    outerHTML: el.outerHTML.slice(0, 500),
    rect: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    },
    ancestors,
    previousSibling: prevEl
      ? {
          tagName: prevEl.tagName,
          classList: Array.from(prevEl.classList),
        }
      : null,
    nextSibling: nextEl
      ? {
          tagName: nextEl.tagName,
          classList: Array.from(nextEl.classList),
        }
      : null,
    selector,
    sourceLocation,
  };
}

export function activate(
  onCapture: (element: CapturedElement) => void,
  onCancel?: () => void,
) {
  if (active) return;
  active = true;
  onCaptureCallback = onCapture;
  onCancelCallback = onCancel ?? null;
  overlay = createOverlay();
  document.addEventListener('mousemove', onMouseMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.body.style.cursor = 'crosshair';
}

export function deactivate() {
  if (!active) return;
  active = false;
  onCaptureCallback = null;
  onCancelCallback = null;
  document.removeEventListener('mousemove', onMouseMove, true);
  document.removeEventListener('click', onClick, true);
  document.removeEventListener('keydown', onKeyDown, true);
  document.body.style.cursor = '';
  if (overlay) {
    overlay.remove();
    overlay = null;
  }
}
