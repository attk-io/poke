import {
  getSourceLocation,
  type SourceLocation,
} from '@/lib/get-source-location';
import { buildUniqueSelector } from '@/lib/build-unique-selector';

export type CapturedElement = {
  tagName: string;
  id: string;
  className: string;
  classList: string[];
  attributes: Record<string, string>;
  textContent: string;
  outerHTML: string;
  rect: { x: number; y: number; width: number; height: number };
  ancestors: { tagName: string; classList: string[] }[];
  previousSibling: { tagName: string; classList: string[] } | null;
  nextSibling: { tagName: string; classList: string[] } | null;
  selector: string;
  sourceLocation?: SourceLocation;
  apiUrl?: string;
};

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    let overlay: HTMLDivElement | null = null;
    let active = false;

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
      // Temporarily hide overlay so elementFromPoint doesn't hit it
      overlay.style.display = 'none';
      const el = document.elementFromPoint(e.clientX, e.clientY);
      overlay.style.display = 'block';

      if (el) {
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

      if (el) {
        const data = captureElement(el);
        void browser.runtime.sendMessage({
          type: 'element-captured',
          data,
        });
      }

      deactivate();
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        deactivate();
      }
    }

    function captureElement(el: Element): CapturedElement {
      const rect = el.getBoundingClientRect();
      const attrs: Record<string, string> = {};
      for (const attr of el.attributes) {
        attrs[attr.name] = attr.value;
      }

      // Ancestor chain (up to 3 parents)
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

      // Siblings
      const prevEl = el.previousElementSibling;
      const nextEl = el.nextElementSibling;

      const sourceLocation = getSourceLocation(el) ?? undefined;
      const selector = buildUniqueSelector(el);
      const apiUrlMeta = document.querySelector(
        'meta[name="devinspector:api-url"]',
      );
      const apiUrl = apiUrlMeta?.getAttribute('content') ?? undefined;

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
        apiUrl,
      };
    }

    function activate() {
      if (active) return;
      active = true;
      overlay = createOverlay();
      document.addEventListener('mousemove', onMouseMove, true);
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKeyDown, true);
      document.body.style.cursor = 'crosshair';
    }

    function deactivate() {
      if (!active) return;
      active = false;
      document.removeEventListener('mousemove', onMouseMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.cursor = '';
      if (overlay) {
        overlay.remove();
        overlay = null;
      }
    }

    // Listen for messages from background
    browser.runtime.onMessage.addListener(
      (message: { type: string }, _sender, sendResponse) => {
        if (message.type === 'activate') {
          activate();
          sendResponse({ ok: true });
        } else if (message.type === 'deactivate') {
          deactivate();
          sendResponse({ ok: true });
        } else if (message.type === 'get-page-config') {
          const apiUrlMeta = document.querySelector(
            'meta[name="devinspector:api-url"]',
          );
          const projectRootMeta = document.querySelector(
            'meta[name="devinspector:project-root"]',
          );
          sendResponse({
            apiUrl: apiUrlMeta?.getAttribute('content') ?? null,
            projectRoot: projectRootMeta?.getAttribute('content') ?? null,
          });
        }
      },
    );
  },
});
