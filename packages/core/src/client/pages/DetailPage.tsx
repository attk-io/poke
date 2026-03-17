import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { ArrowLeft, Crosshair, SquareTerminal } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Switch } from '../components/ui/switch';
import * as api from '../api';
import type { CapturedElement } from '../types';
import { debounce } from '../lib/debounce';
import { generateCodename } from '../lib/generate-codename';
import {
  serializeAnnotation,
  DEFAULT_FIELD_TOGGLES,
  DEFAULT_ANNOTATION_META,
  type AnnotationFieldToggles,
  type AnnotationFieldKey,
  type AnnotationMeta,
  type AnnotationStatus,
  type AnnotationType,
} from '../lib/serialize-annotation';
import {
  migrateAnnotation,
  getTogglesFromFrontmatter,
  type RawAnnotation,
} from '../lib/migrate-annotation';

type DetailPageProps = {
  element?: CapturedElement;
  annotationId?: string;
  onBack: () => void;
  onReinspect: (annotationId?: string) => void;
  onSend: (annotationId: string) => void;
};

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
  };
};

function capturedElementToDetail(el: CapturedElement): DetailData {
  return { ...el };
}

function annotationToDetail(raw: RawAnnotation): DetailData {
  const fm = raw.frontmatter;
  const source = fm.source as Record<string, unknown> | undefined;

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
        }
      : undefined,
  };
}

function detailToCapturedElement(detail: DetailData): CapturedElement {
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
  };
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2.5 mt-5 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground first:mt-0">
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" />
    </h2>
  );
}

function StatusMessage({
  variant,
  children,
}: {
  variant: 'success' | 'error' | 'neutral';
  children: React.ReactNode;
}) {
  return (
    <div
      className={`mb-3 border-l-2 px-3 py-2 text-xs ${
        variant === 'success'
          ? 'border-primary bg-brand-light/40 text-brand-muted dark:border-primary dark:bg-primary/10 dark:text-primary'
          : variant === 'error'
            ? 'border-destructive bg-destructive/5 text-destructive'
            : 'border-muted-foreground/30 bg-muted text-muted-foreground'
      }`}
    >
      {children}
    </div>
  );
}

function formatRelativeTime(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 10) return 'Saved seconds ago';
  if (seconds < 60) return `Saved ${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Saved ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `Saved ${hours}h ago`;
}

function trimAnnotationPath(absolutePath: string): string {
  const marker = '.devinspector/';
  const idx = absolutePath.indexOf(marker);
  if (idx === -1) return absolutePath;
  return './' + absolutePath.slice(idx);
}

export function DetailPage({
  element,
  annotationId: initialAnnotationId,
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
  const [filePath, setFilePath] = useState<string | undefined>(undefined);
  const needsLoad = !element && !!initialAnnotationId;

  const [loadStatus, setLoadStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'error'
  >(needsLoad ? 'loading' : 'idle');
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [createMessage, setCreateMessage] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [relativeTime, setRelativeTime] = useState('');
  const [loadError, setLoadError] = useState('');

  // Refs for auto-save (avoid stale closures in debounced callback)
  const annotationIdRef = useRef(annotationId);
  annotationIdRef.current = annotationId;
  const dataRef = useRef(data);
  dataRef.current = data;
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const createdAtRef = useRef(createdAt);
  createdAtRef.current = createdAt;

  useEffect(() => {
    if (element || !initialAnnotationId) return;

    api
      .getAnnotation(initialAnnotationId)
      .then((raw) => {
        const r = raw as RawAnnotation | { ok: false; error: string };
        if ('ok' in r && r.ok === false) {
          setLoadStatus('error');
          setLoadError((r as { error: string }).error ?? 'Not found');
          return;
        }
        const migrated = migrateAnnotation(r as RawAnnotation);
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
  }, [element, initialAnnotationId]);

  // Relative time ticker
  useEffect(() => {
    if (!lastSavedAt) return;
    setRelativeTime(formatRelativeTime(lastSavedAt));
    const interval = setInterval(() => {
      setRelativeTime(formatRelativeTime(lastSavedAt));
    }, 15_000);
    return () => clearInterval(interval);
  }, [lastSavedAt]);

  const persistAnnotation = useCallback(() => {
    const currentData = dataRef.current;
    const currentId = annotationIdRef.current;
    if (!currentData || !currentId) return;

    setSaveStatus('saving');

    const captured = detailToCapturedElement(currentData);
    const content = serializeAnnotation(
      captured,
      currentId,
      fieldsRef.current,
      createdAtRef.current,
      metaRef.current,
    );

    api
      .saveAnnotation(currentId, content)
      .then((response) => {
        if (response.ok) {
          setSaveStatus('saved');
          setLastSavedAt(new Date());
          if (response.path) {
            setFilePath(response.path);
          }
        } else {
          setSaveStatus('error');
          setSaveMessage(response.error ?? 'Unknown error');
        }
      })
      .catch((err: unknown) => {
        setSaveStatus('error');
        setSaveMessage(String(err));
      });
  }, []);

  const debouncedSave = useMemo(
    () => debounce(persistAnnotation, 1500),
    [persistAnnotation],
  );

  function triggerAutoSave() {
    if (!annotationIdRef.current) return;
    setSaveStatus('idle');
    debouncedSave();
  }

  const toggleField = useCallback(
    (key: AnnotationFieldKey) => {
      setFields((prev) => ({ ...prev, [key]: !prev[key] }));
      triggerAutoSave();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function handleCreate() {
    if (!data) return;

    setSaveStatus('saving');
    setSaveMessage('');

    const codename = generateCodename();
    const captured = detailToCapturedElement(data);
    const content = serializeAnnotation(
      captured,
      codename,
      fields,
      createdAt,
      meta,
    );

    api
      .saveAnnotation(codename, content)
      .then((response) => {
        if (response.ok) {
          setSaveStatus('saved');
          setLastSavedAt(new Date());
          setAnnotationId(codename);
          const trimmedPath = response.path
            ? trimAnnotationPath(response.path)
            : '';
          setCreateMessage(`Created annotation file: ${trimmedPath}`);
          if (response.path) {
            setFilePath(response.path);
          }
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

  if (loadStatus === 'loading') {
    return (
      <div className="overflow-y-auto px-5 py-6">
        <div className="mb-4 flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 hover:text-primary"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="font-display text-xl text-foreground">Annotation</h1>
        </div>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error' || !data) {
    return (
      <div className="overflow-y-auto px-5 py-6">
        <div className="mb-4 flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 hover:text-primary"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="font-display text-xl text-foreground">Annotation</h1>
        </div>
        <StatusMessage variant="error">{loadError}</StatusMessage>
      </div>
    );
  }

  const ancestors = buildAncestorBreadcrumb(data);

  return (
    <div className="overflow-y-auto px-5 py-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 hover:text-primary"
            onClick={onBack}
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="font-display text-xl text-foreground">
            {annotationId ?? 'New Annotation'}
          </h1>
        </div>
        <div className="flex gap-1.5">
          {!annotationId && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleCreate}
              disabled={saveStatus === 'saving'}
            >
              {saveStatus === 'saving' ? 'Creating...' : 'Create'}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleReinspect}
            title="Re-inspect"
            className="hover:text-primary"
          >
            <Crosshair className="size-4" />
            Re-Select Element
          </Button>
          {annotationId && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSend}
              className="hover:text-primary"
            >
              <SquareTerminal className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {filePath && (
        <code className="mb-3 block rounded bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
          {trimAnnotationPath(filePath)}
        </code>
      )}

      {annotationId && saveStatus === 'saved' && (
        <StatusMessage variant="neutral">{relativeTime}</StatusMessage>
      )}
      {annotationId && saveStatus === 'saving' && (
        <StatusMessage variant="neutral">Saving...</StatusMessage>
      )}
      {saveStatus === 'error' && (
        <StatusMessage variant="error">Error: {saveMessage}</StatusMessage>
      )}
      {createMessage && (
        <StatusMessage variant="success">{createMessage}</StatusMessage>
      )}

      <SectionHeading>Details</SectionHeading>

      <div className="mb-3.5 flex gap-3">
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Status
          </label>
          <select
            className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground shadow-sm transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
            value={meta.status}
            onChange={(e) => {
              setMeta((prev) => ({
                ...prev,
                status: e.target.value as AnnotationStatus,
              }));
              triggerAutoSave();
            }}
          >
            <option value="open">Open</option>
            <option value="complete">Complete</option>
            <option value="canceled">Canceled</option>
          </select>
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Type
          </label>
          <select
            className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground shadow-sm transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
            value={meta.type}
            onChange={(e) => {
              setMeta((prev) => ({
                ...prev,
                type: e.target.value as AnnotationType,
              }));
              triggerAutoSave();
            }}
          >
            <option value="bug">Bug</option>
            <option value="enhancement">Enhancement</option>
          </select>
        </div>
      </div>

      <div className="mb-3.5">
        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Prompt
        </label>
        <textarea
          className="w-full rounded border border-input bg-background px-2.5 py-2 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          rows={3}
          placeholder="Describe the issue or change you want"
          value={meta.prompt}
          onChange={(e) => {
            setMeta((prev) => ({ ...prev, prompt: e.target.value }));
            triggerAutoSave();
          }}
        />
      </div>

      <SectionHeading>Element Data</SectionHeading>

      <div className="mb-3">
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.source}
            onCheckedChange={() => toggleField('source')}
          />
          Source
        </label>
        {fields.source && data.sourceLocation && (
          <div className="border-l-2 border-primary bg-brand-light/30 px-3 py-2 dark:bg-primary/10">
            <code className="text-sm text-foreground">
              {data.sourceLocation.fileName}:{data.sourceLocation.lineNumber}
            </code>
            {data.sourceLocation.componentName !== 'Unknown' && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                in &lt;{data.sourceLocation.componentName}&gt;
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mb-3">
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.selector}
            onCheckedChange={() => toggleField('selector')}
          />
          Element Query Selector
        </label>
        {fields.selector && (
          <code className="block rounded bg-muted px-2.5 py-1.5 text-sm break-all">
            {data.selector}
          </code>
        )}
      </div>

      <div className="mb-3">
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.ancestors}
            onCheckedChange={() => toggleField('ancestors')}
          />
          Ancestors
        </label>
        {fields.ancestors && (
          <code className="block rounded bg-muted px-2.5 py-1.5 text-xs break-all">
            {ancestors}
          </code>
        )}
      </div>

      {(data.previousSibling || data.nextSibling) && (
        <div className="mb-3">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Switch
              size="sm"
              checked={fields.siblings}
              onCheckedChange={() => toggleField('siblings')}
            />
            Siblings
          </label>
          {fields.siblings && (
            <div className="rounded bg-muted px-2.5 py-1.5 text-xs">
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

      {Object.keys(data.attributes).length > 0 && (
        <div className="mb-3">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Switch
              size="sm"
              checked={fields.attributes}
              onCheckedChange={() => toggleField('attributes')}
            />
            Attributes
          </label>
          {fields.attributes && (
            <div className="rounded bg-muted px-2.5 py-1.5 text-xs">
              {Object.entries(data.attributes).map(([key, value]) => (
                <div key={key} className="flex gap-1">
                  <span className="font-medium text-foreground">{key}:</span>
                  <span className="break-all text-muted-foreground">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mb-3">
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.textContent}
            onCheckedChange={() => toggleField('textContent')}
          />
          Text Content
        </label>
        {fields.textContent && (
          <p className="rounded bg-muted px-2.5 py-1.5 text-xs break-all">
            {data.textContent}
          </p>
        )}
      </div>

      <div className="mb-3">
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.boundingRect}
            onCheckedChange={() => toggleField('boundingRect')}
          />
          Bounding Rect
        </label>
        {fields.boundingRect && (
          <code className="block rounded bg-muted px-2.5 py-1.5 text-xs">
            {data.rect.width.toFixed(0)}x{data.rect.height.toFixed(0)} @ (
            {data.rect.x.toFixed(0)}, {data.rect.y.toFixed(0)})
          </code>
        )}
      </div>

      <div>
        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Switch
            size="sm"
            checked={fields.outerHTML}
            onCheckedChange={() => toggleField('outerHTML')}
          />
          outerHTML
        </label>
        {fields.outerHTML && (
          <pre className="max-h-40 overflow-auto rounded bg-muted px-2.5 py-1.5 text-xs break-all whitespace-pre-wrap">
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
