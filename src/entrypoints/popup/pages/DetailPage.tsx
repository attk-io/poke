import { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Crosshair, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { CapturedElement } from '../../content';
import type { PageConfig } from '../types';
import { generateCodename } from '@/lib/generate-codename';
import {
  serializeAnnotation,
  DEFAULT_FIELD_TOGGLES,
  DEFAULT_ANNOTATION_META,
  type AnnotationFieldToggles,
  type AnnotationFieldKey,
  type AnnotationMeta,
  type AnnotationStatus,
  type AnnotationType,
} from '@/lib/serialize-annotation';
import {
  migrateAnnotation,
  getTogglesFromFrontmatter,
  type RawAnnotation,
} from '@/lib/migrate-annotation';

type DetailPageProps = {
  element?: CapturedElement;
  annotationId?: string;
  pageConfig: PageConfig;
  onBack: () => void;
  onReinspect: (annotationId?: string) => void;
  onSend: (annotationId: string) => void;
};

/** Shape used internally to render all fields uniformly. */
type DetailData = {
  tagName: string;
  id: string;
  classList: string[];
  selector: string;
  attributes: Record<string, string>;
  textContent: string;
  outerHTML: string;
  rect: { x: number; y: number; width: number; height: number };
  ancestors: { tagName: string; classList: string[] }[];
  previousSibling: { tagName: string; classList: string[] } | null;
  nextSibling: { tagName: string; classList: string[] } | null;
  sourceLocation?: {
    fileName: string;
    lineNumber: number;
    componentName: string;
    projectRoot: string | null;
  };
  apiUrl?: string;
};

function capturedElementToDetail(el: CapturedElement): DetailData {
  return { ...el };
}

function annotationToDetail(raw: RawAnnotation): DetailData {
  const fm = raw.frontmatter;
  const source = fm.source as Record<string, unknown> | undefined;

  // Parse rect from frontmatter — could be a string like "{ x: 0, y: 0, width: 100, height: 50 }"
  // or an object already parsed
  let rect = { x: 0, y: 0, width: 0, height: 0 };
  if (fm.rect) {
    if (typeof fm.rect === 'string') {
      const m = fm.rect.match(
        /x:\s*([\d.]+).*y:\s*([\d.]+).*width:\s*([\d.]+).*height:\s*([\d.]+)/,
      );
      if (m) {
        rect = {
          x: Number(m[1]),
          y: Number(m[2]),
          width: Number(m[3]),
          height: Number(m[4]),
        };
      }
    } else if (typeof fm.rect === 'object') {
      const r = fm.rect as Record<string, unknown>;
      rect = {
        x: Number(r.x ?? 0),
        y: Number(r.y ?? 0),
        width: Number(r.width ?? 0),
        height: Number(r.height ?? 0),
      };
    }
  }

  // Parse ancestors
  const ancestors: { tagName: string; classList: string[] }[] = [];
  if (Array.isArray(fm.ancestors)) {
    for (const a of fm.ancestors) {
      const str = String(a);
      const parts = str.split('.');
      ancestors.push({
        tagName: (parts[0] ?? '').toUpperCase(),
        classList: parts.slice(1),
      });
    }
  }

  // Parse siblings
  function parseSibling(
    val: unknown,
  ): { tagName: string; classList: string[] } | null {
    if (!val || typeof val !== 'string') return null;
    const parts = val.split('.');
    return {
      tagName: (parts[0] ?? '').toUpperCase(),
      classList: parts.slice(1),
    };
  }

  return {
    tagName: ((fm.tag_name as string) ?? '').toUpperCase(),
    id: (fm.element_id as string) ?? '',
    classList: Array.isArray(fm.class_list) ? (fm.class_list as string[]) : [],
    selector: (fm.selector as string) ?? '',
    attributes:
      fm.attributes && typeof fm.attributes === 'object'
        ? (fm.attributes as Record<string, string>)
        : {},
    textContent: (fm.text_content as string) ?? '',
    outerHTML: (fm.outer_html as string) ?? '',
    rect,
    ancestors,
    previousSibling: parseSibling(fm.previous_sibling),
    nextSibling: parseSibling(fm.next_sibling),
    sourceLocation: source
      ? {
          fileName: (source.file as string) ?? '',
          lineNumber: Number(source.line ?? 0),
          componentName: (source.component as string) ?? 'Unknown',
          projectRoot: (source.project_root as string) ?? null,
        }
      : undefined,
  };
}

function detailToCapturedElement(
  detail: DetailData,
  apiUrl?: string,
): CapturedElement {
  return {
    tagName: detail.tagName,
    id: detail.id,
    className: detail.classList.join(' '),
    classList: detail.classList,
    selector: detail.selector,
    attributes: detail.attributes,
    textContent: detail.textContent,
    outerHTML: detail.outerHTML,
    rect: detail.rect,
    ancestors: detail.ancestors,
    previousSibling: detail.previousSibling,
    nextSibling: detail.nextSibling,
    sourceLocation: detail.sourceLocation,
    apiUrl,
  };
}

export function DetailPage({
  element,
  annotationId: initialAnnotationId,
  pageConfig,
  onBack,
  onReinspect,
  onSend,
}: DetailPageProps) {
  const [data, setData] = useState<DetailData | null>(
    element ? capturedElementToDetail(element) : null,
  );
  const [annotationId, setAnnotationId] = useState<string | undefined>(
    initialAnnotationId,
  );
  const [createdAt, setCreatedAt] = useState<string | undefined>(undefined);
  const [fields, setFields] = useState<AnnotationFieldToggles>({
    ...DEFAULT_FIELD_TOGGLES,
  });
  const [meta, setMeta] = useState<AnnotationMeta>({
    ...DEFAULT_ANNOTATION_META,
  });
  const needsLoad = !element && !!initialAnnotationId;
  const configMissing =
    needsLoad && (!pageConfig.apiUrl || !pageConfig.projectRoot);

  const [loadStatus, setLoadStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >(configMissing ? 'error' : needsLoad ? 'loading' : 'idle');
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [loadError, setLoadError] = useState(
    configMissing ? 'DevInspector plugin not detected' : '',
  );

  // Load annotation from API when given an annotationId
  useEffect(() => {
    if (element || !initialAnnotationId) return;
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    void browser.runtime
      .sendMessage({
        type: 'get-annotation',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
        id: initialAnnotationId,
      })
      .then((raw: RawAnnotation | { ok: false; error: string }) => {
        if ('ok' in raw && raw.ok === false) {
          setLoadStatus('error');
          setLoadError((raw as { error: string }).error ?? 'Not found');
          return;
        }
        const migrated = migrateAnnotation(raw as RawAnnotation);
        setData(annotationToDetail(migrated));
        setFields(getTogglesFromFrontmatter(migrated.frontmatter));
        setCreatedAt((migrated.frontmatter.created_at as string) ?? undefined);
        setMeta({
          status:
            (migrated.frontmatter.status as AnnotationStatus) ??
            DEFAULT_ANNOTATION_META.status,
          type:
            (migrated.frontmatter.type as AnnotationType) ??
            DEFAULT_ANNOTATION_META.type,
          prompt: (migrated.frontmatter.prompt as string) ?? '',
        });
        setLoadStatus('loaded');
      })
      .catch((err: unknown) => {
        setLoadStatus('error');
        setLoadError(String(err));
      });
  }, [element, initialAnnotationId, pageConfig.apiUrl, pageConfig.projectRoot]);

  const toggleField = useCallback((key: AnnotationFieldKey) => {
    setFields((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  function getApiUrl(): string | null {
    return element?.apiUrl ?? pageConfig.apiUrl ?? null;
  }

  function getProjectRoot(): string | null {
    return data?.sourceLocation?.projectRoot ?? pageConfig.projectRoot ?? null;
  }

  function handleSave() {
    if (!data) return;
    const projectRoot = getProjectRoot();
    const apiUrl = getApiUrl();
    if (!projectRoot || !apiUrl) return;

    setSaveStatus('saving');
    setSaveMessage('');

    const codename = annotationId ?? generateCodename();
    const captured = detailToCapturedElement(data, apiUrl);
    const content = serializeAnnotation(
      captured,
      codename,
      fields,
      createdAt,
      meta,
    );
    const targetDir = `${projectRoot}/.devinspector/annotations`;

    void browser.runtime
      .sendMessage({
        type: 'save-annotation',
        targetDir,
        filename: codename,
        content,
        apiUrl,
      })
      .then((response: { ok: boolean; path?: string; error?: string }) => {
        if (response.ok) {
          setSaveStatus('saved');
          setSaveMessage(response.path ?? '');
          setAnnotationId(codename);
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

  function handleReinspect() {
    onReinspect(annotationId);
  }

  function handleSend() {
    if (!annotationId) return;
    onSend(annotationId);
  }

  // Loading / error states for annotation fetch
  if (loadStatus === 'loading') {
    return (
      <div className="w-[400px] p-4">
        <div className="mb-3 flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="text-lg font-semibold">Annotation</h1>
        </div>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error' || !data) {
    return (
      <div className="w-[400px] p-4">
        <div className="mb-3 flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="text-lg font-semibold">Annotation</h1>
        </div>
        <div className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 break-all dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {loadError}
        </div>
      </div>
    );
  }

  const ancestors = buildAncestorBreadcrumb(data);
  const canSave = !!(getProjectRoot() && getApiUrl());

  return (
    <div className="w-[400px] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="text-lg font-semibold">
            {annotationId ?? 'DevInspector'}
          </h1>
        </div>
        <div className="flex gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSave}
            disabled={!canSave || saveStatus === 'saving'}
            title={!canSave ? 'Project root or API not detected' : undefined}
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
          {annotationId && (
            <Button variant="outline" size="sm" onClick={handleSend}>
              <Send className="size-4" />
            </Button>
          )}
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

      {/* Details section */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Details
      </h2>

      <div className="mb-3 flex gap-3">
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Status
          </label>
          <select
            className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            value={meta.status}
            onChange={(e) =>
              setMeta((prev) => ({
                ...prev,
                status: e.target.value as AnnotationStatus,
              }))
            }
          >
            <option value="open">Open</option>
            <option value="complete">Complete</option>
            <option value="canceled">Canceled</option>
          </select>
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Type
          </label>
          <select
            className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            value={meta.type}
            onChange={(e) =>
              setMeta((prev) => ({
                ...prev,
                type: e.target.value as AnnotationType,
              }))
            }
          >
            <option value="bug">Bug</option>
            <option value="enhancement">Enhancement</option>
          </select>
        </div>
      </div>

      <div className="mb-3">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          Prompt
        </label>
        <textarea
          className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm shadow-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring"
          rows={3}
          placeholder="Describe the issue or change you want — e.g. 'The hover state on this button doesn't match the design'"
          value={meta.prompt}
          onChange={(e) =>
            setMeta((prev) => ({ ...prev, prompt: e.target.value }))
          }
        />
      </div>

      <hr className="my-4 border-border" />

      {/* Element Data section */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Element Data
      </h2>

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
        {fields.source && data.sourceLocation && (
          <div className="rounded border border-blue-200 bg-blue-50 px-2 py-1.5 dark:border-blue-800 dark:bg-blue-950">
            <code className="text-sm text-blue-900 dark:text-blue-100">
              {data.sourceLocation.fileName}:{data.sourceLocation.lineNumber}
            </code>
            {data.sourceLocation.componentName !== 'Unknown' && (
              <div className="mt-0.5 text-xs text-blue-600 dark:text-blue-400">
                in &lt;{data.sourceLocation.componentName}&gt;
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
            {data.sourceLocation?.projectRoot ??
              pageConfig.projectRoot ??
              'Unknown'}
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
            {data.selector}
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
      {(data.previousSibling || data.nextSibling) && (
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
              {data.previousSibling && (
                <div>
                  <span className="text-muted-foreground">prev: </span>
                  <code>{formatSibling(data.previousSibling)}</code>
                </div>
              )}
              {data.nextSibling && (
                <div>
                  <span className="text-muted-foreground">next: </span>
                  <code>{formatSibling(data.nextSibling)}</code>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Attributes */}
      {Object.keys(data.attributes).length > 0 && (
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
              {Object.entries(data.attributes).map(([key, value]) => (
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
            {data.textContent}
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
            {data.rect.width.toFixed(0)}x{data.rect.height.toFixed(0)} @ (
            {data.rect.x.toFixed(0)}, {data.rect.y.toFixed(0)})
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
            {data.outerHTML}
          </pre>
        )}
      </div>
    </div>
  );
}

function buildAncestorBreadcrumb(detail: DetailData): string {
  const parts = detail.ancestors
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
