import { useEffect, useState } from 'react';
import { ArrowLeft, Crosshair } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { CapturedElement } from '../content';
import { generateCodename } from '@/lib/generate-codename';
import {
  serializeAnnotation,
  type AnnotationFieldToggles,
} from '@/lib/serialize-annotation';

export default function App() {
  const [element, setElement] = useState<CapturedElement | null>(null);
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [fields, setFields] = useState<AnnotationFieldToggles>({
    source: true,
    projectRoot: true,
    selector: true,
    ancestors: false,
    siblings: false,
    attributes: false,
    textContent: false,
    boundingRect: false,
    outerHTML: false,
  });

  function toggleField(key: keyof AnnotationFieldToggles) {
    setFields((prev) => ({ ...prev, [key]: !prev[key] }));
  }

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

  function handleCancel() {
    setElement(null);
    setSaveStatus('idle');
    setSaveMessage('');
  }

  function handleReinspect() {
    setElement(null);
    setSaveStatus('idle');
    setSaveMessage('');
    void browser.runtime
      .sendMessage({ type: 'activate-inspector' })
      .then(() => {
        window.close();
      });
  }

  function handleSaveAnnotation() {
    if (!element) return;
    const projectRoot = element.sourceLocation?.projectRoot;
    if (!projectRoot || !element.apiUrl) return;

    setSaveStatus('saving');
    setSaveMessage('');

    const codename = generateCodename();
    const content = serializeAnnotation(element, codename, fields);
    const targetDir = `${projectRoot}/.devinspector/annotations`;

    void browser.runtime
      .sendMessage({
        type: 'save-annotation',
        targetDir,
        filename: codename,
        content,
        apiUrl: element.apiUrl,
      })
      .then((response: { ok: boolean; path?: string; error?: string }) => {
        if (response.ok) {
          setSaveStatus('saved');
          setSaveMessage(response.path ?? '');
        } else {
          setSaveStatus('error');
          setSaveMessage(response.error ?? 'Unknown error');
        }
      })
      .catch((err: unknown) => {
        setSaveStatus('error');
        setSaveMessage(String(err));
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
          <Crosshair className="size-4" />
          Inspect element
        </Button>
      </div>
    );
  }

  const ancestors = buildAncestorBreadcrumb(element);

  return (
    <div className="w-[400px] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={handleCancel}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="text-lg font-semibold">DevInspector</h1>
        </div>
        <div className="flex gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveAnnotation}
            disabled={
              !element.sourceLocation?.projectRoot ||
              !element.apiUrl ||
              saveStatus === 'saving'
            }
            title={
              !element.sourceLocation?.projectRoot
                ? 'Project root not detected'
                : !element.apiUrl
                  ? 'DevInspector plugin not detected'
                  : undefined
            }
          >
            {saveStatus === 'saving' ? 'Saving...' : 'Save'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleReinspect}
            title="Re-inspect"
          >
            <Crosshair className="size-4" />
          </Button>
        </div>
      </div>

      {saveStatus === 'saved' && (
        <div className="mb-3 rounded border border-green-200 bg-green-50 px-2 py-1.5 text-xs text-green-800 break-all dark:border-green-800 dark:bg-green-950 dark:text-green-200">
          Saved: {saveMessage}
        </div>
      )}
      {saveStatus === 'error' && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 break-all dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          Error: {saveMessage}
        </div>
      )}

      {/* Source location */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.source}
            onCheckedChange={() => toggleField('source')}
          />
          Source
        </label>
        {fields.source && (
          <div className="rounded border border-blue-200 bg-blue-50 px-2 py-1.5 dark:border-blue-800 dark:bg-blue-950">
            <code className="text-sm text-blue-900 dark:text-blue-100">
              {element.sourceLocation?.fileName}:
              {element.sourceLocation?.lineNumber}
            </code>
            {element.sourceLocation &&
              element.sourceLocation.componentName !== 'Unknown' && (
                <div className="mt-0.5 text-xs text-blue-600 dark:text-blue-400">
                  in &lt;{element.sourceLocation?.componentName}&gt;
                </div>
              )}
          </div>
        )}
      </div>

      {/* Project root */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.projectRoot}
            onCheckedChange={() => toggleField('projectRoot')}
          />
          Project Root
        </label>
        {fields.projectRoot && (
          <code className="block rounded bg-muted px-2 py-1 text-sm break-all">
            {element.sourceLocation?.projectRoot ?? 'Unknown'}
          </code>
        )}
      </div>

      {/* Unique CSS selector */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.selector}
            onCheckedChange={() => toggleField('selector')}
          />
          Element Query Selector
        </label>
        {fields.selector && (
          <code className="block rounded bg-muted px-2 py-1 text-sm break-all">
            {element.selector}
          </code>
        )}
      </div>

      {/* Ancestor breadcrumb */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.ancestors}
            onCheckedChange={() => toggleField('ancestors')}
          />
          Ancestors
        </label>
        {fields.ancestors && (
          <code className="block rounded bg-muted px-2 py-1 text-xs break-all">
            {ancestors}
          </code>
        )}
      </div>

      {/* Siblings */}
      {(element.previousSibling || element.nextSibling) && (
        <div className="mb-3">
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Switch
              size="sm"
              checked={fields.siblings}
              onCheckedChange={() => toggleField('siblings')}
            />
            Siblings
          </label>
          {fields.siblings && (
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
          )}
        </div>
      )}

      {/* Attributes */}
      {Object.keys(element.attributes).length > 0 && (
        <div className="mb-3">
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Switch
              size="sm"
              checked={fields.attributes}
              onCheckedChange={() => toggleField('attributes')}
            />
            Attributes
          </label>
          {fields.attributes && (
            <div className="rounded bg-muted px-2 py-1 text-xs">
              {Object.entries(element.attributes).map(([key, value]) => (
                <div key={key} className="flex gap-1">
                  <span className="font-medium">{key}:</span>
                  <span className="break-all text-muted-foreground">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Text content */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.textContent}
            onCheckedChange={() => toggleField('textContent')}
          />
          Text Content
        </label>
        {fields.textContent && (
          <p className="rounded bg-muted px-2 py-1 text-xs break-all">
            {element.textContent}
          </p>
        )}
      </div>

      {/* Bounding rect */}
      <div className="mb-3">
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.boundingRect}
            onCheckedChange={() => toggleField('boundingRect')}
          />
          Bounding Rect
        </label>
        {fields.boundingRect && (
          <code className="block rounded bg-muted px-2 py-1 text-xs">
            {element.rect.width.toFixed(0)}x{element.rect.height.toFixed(0)} @ (
            {element.rect.x.toFixed(0)}, {element.rect.y.toFixed(0)})
          </code>
        )}
      </div>

      {/* outerHTML */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.outerHTML}
            onCheckedChange={() => toggleField('outerHTML')}
          />
          outerHTML
        </label>
        {fields.outerHTML && (
          <pre className="max-h-40 overflow-auto rounded bg-muted px-2 py-1 text-xs break-all whitespace-pre-wrap">
            {element.outerHTML}
          </pre>
        )}
      </div>
    </div>
  );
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
