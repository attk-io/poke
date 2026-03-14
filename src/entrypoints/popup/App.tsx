import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CapturedElement } from '../content';

export default function App() {
  const [element, setElement] = useState<CapturedElement | null>(null);

  useEffect(() => {
    browser.runtime
      .sendMessage({ type: 'get-captured-element' })
      .then((data: CapturedElement | null) => {
        if (data) setElement(data);
      })
      .catch(() => {});
  }, []);

  function handleInspect() {
    void browser.runtime
      .sendMessage({ type: 'activate-inspector' })
      .then(() => {
        window.close();
      });
  }

  function handleReinspect() {
    setElement(null);
    void browser.runtime
      .sendMessage({ type: 'activate-inspector' })
      .then(() => {
        window.close();
      });
  }

  if (!element) {
    return (
      <div className="w-[400px] p-4">
        <h1 className="mb-3 text-lg font-semibold">DevInspector</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Click the button below, then click any element on the page to inspect
          it.
        </p>
        <Button onClick={handleInspect} className="w-full">
          Inspect Element
        </Button>
      </div>
    );
  }

  const selector = buildSelector(element);
  const ancestors = buildAncestorBreadcrumb(element);

  return (
    <div className="w-[400px] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-lg font-semibold">DevInspector</h1>
        <Button variant="outline" size="sm" onClick={handleReinspect}>
          Re-inspect
        </Button>
      </div>

      {/* Element selector */}
      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          Element
        </label>
        <code className="block rounded bg-muted px-2 py-1 text-sm break-all">
          {selector}
        </code>
      </div>

      {/* Ancestor breadcrumb */}
      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          Ancestors
        </label>
        <code className="block rounded bg-muted px-2 py-1 text-xs break-all">
          {ancestors}
        </code>
      </div>

      {/* Siblings */}
      {(element.previousSibling || element.nextSibling) && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Siblings
          </label>
          <div className="rounded bg-muted px-2 py-1 text-xs">
            {element.previousSibling && (
              <div>
                <span className="text-muted-foreground">prev: </span>
                <code>{formatSibling(element.previousSibling)}</code>
              </div>
            )}
            {element.nextSibling && (
              <div>
                <span className="text-muted-foreground">next: </span>
                <code>{formatSibling(element.nextSibling)}</code>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attributes */}
      {Object.keys(element.attributes).length > 0 && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Attributes
          </label>
          <div className="rounded bg-muted px-2 py-1 text-xs">
            {Object.entries(element.attributes).map(([key, value]) => (
              <div key={key} className="flex gap-1">
                <span className="font-medium">{key}:</span>
                <span className="break-all text-muted-foreground">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Text content */}
      {element.textContent && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Text Content
          </label>
          <p className="rounded bg-muted px-2 py-1 text-xs break-all">
            {element.textContent}
          </p>
        </div>
      )}

      {/* Bounding rect */}
      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          Bounding Rect
        </label>
        <code className="block rounded bg-muted px-2 py-1 text-xs">
          {element.rect.width.toFixed(0)}x{element.rect.height.toFixed(0)} @ (
          {element.rect.x.toFixed(0)}, {element.rect.y.toFixed(0)})
        </code>
      </div>

      {/* outerHTML */}
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          outerHTML
        </label>
        <pre className="max-h-40 overflow-auto rounded bg-muted px-2 py-1 text-xs break-all whitespace-pre-wrap">
          {element.outerHTML}
        </pre>
      </div>
    </div>
  );
}

function buildSelector(el: CapturedElement): string {
  let s = el.tagName.toLowerCase();
  if (el.id) s += `#${el.id}`;
  if (el.classList.length > 0) s += '.' + el.classList.join('.');
  return s;
}

function buildAncestorBreadcrumb(el: CapturedElement): string {
  const parts = el.ancestors
    .map((a) => {
      let s = a.tagName.toLowerCase();
      if (a.classList.length > 0) s += '.' + a.classList.join('.');
      return s;
    })
    .reverse();
  parts.push('[selected]');
  return parts.join(' > ');
}

function formatSibling(s: { tagName: string; classList: string[] }): string {
  let str = s.tagName.toLowerCase();
  if (s.classList.length > 0) str += '.' + s.classList.join('.');
  return str;
}
