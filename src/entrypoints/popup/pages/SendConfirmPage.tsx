import { useEffect, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClaudeOptionsControls } from '@/components/ClaudeOptionsControls';
import { CLAUDE_DEFAULTS, type ClaudeOptions } from '@/lib/claude-options';
import type { PageConfig } from '../types';
import {
  type AnnotationFieldToggles,
  type AnnotationMeta,
  DEFAULT_ANNOTATION_META,
  DEFAULT_FIELD_TOGGLES,
  type AnnotationStatus,
  type AnnotationType,
} from '@/lib/serialize-annotation';
import {
  migrateAnnotation,
  getTogglesFromFrontmatter,
  type RawAnnotation,
} from '@/lib/migrate-annotation';

type SendConfirmPageProps = {
  annotationId: string;
  pageConfig: PageConfig;
  onBack: () => void;
};

/** Shape used to render annotation fields in read-only mode. */
type PreviewData = {
  tagName: string;
  selector: string;
  ancestors: { tagName: string; classList: string[] }[];
  previousSibling: { tagName: string; classList: string[] } | null;
  nextSibling: { tagName: string; classList: string[] } | null;
  attributes: Record<string, string>;
  textContent: string;
  outerHTML: string;
  rect: { x: number; y: number; width: number; height: number };
  sourceLocation?: {
    fileName: string;
    lineNumber: number;
    componentName: string;
    projectRoot: string | null;
  };
};

function annotationToPreview(raw: RawAnnotation): PreviewData {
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

export function SendConfirmPage({
  annotationId,
  pageConfig,
  onBack,
}: SendConfirmPageProps) {
  const [data, setData] = useState<PreviewData | null>(null);
  const [fields, setFields] = useState<AnnotationFieldToggles>({
    ...DEFAULT_FIELD_TOGGLES,
  });
  const [meta, setMeta] = useState<AnnotationMeta>({
    ...DEFAULT_ANNOTATION_META,
  });
  const [claudeOptions, setClaudeOptions] = useState<ClaudeOptions>({
    ...CLAUDE_DEFAULTS,
  });

  const configMissing = !pageConfig.apiUrl || !pageConfig.projectRoot;

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    configMissing ? 'error' : 'loading',
  );
  const [loadError, setLoadError] = useState(
    configMissing ? 'DevInspector plugin not detected' : '',
  );

  const [sendStatus, setSendStatus] = useState<
    'idle' | 'sending' | 'sent' | 'error'
  >('idle');
  const [sendMessage, setSendMessage] = useState('');

  const annotationFilePath = pageConfig.projectRoot
    ? `${pageConfig.projectRoot}/.devinspector/annotations/${annotationId}.md`
    : null;

  // Load settings defaults for claude options
  useEffect(() => {
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    void browser.runtime
      .sendMessage({
        type: 'get-settings',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
      })
      .then(
        (
          data:
            | {
                settings: { terminal: string; claude?: ClaudeOptions };
                defaults: { terminal: string };
              }
            | { ok: false; error: string },
        ) => {
          if ('ok' in data && data.ok === false) return;
          const result = data as {
            settings: { terminal: string; claude?: ClaudeOptions };
          };
          if (result.settings.claude) {
            setClaudeOptions({ ...CLAUDE_DEFAULTS, ...result.settings.claude });
          }
        },
      )
      .catch(() => {
        // Settings load failure is non-fatal — defaults are fine
      });
  }, [pageConfig.apiUrl, pageConfig.projectRoot]);

  // Load annotation data
  useEffect(() => {
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    void browser.runtime
      .sendMessage({
        type: 'get-annotation',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
        id: annotationId,
      })
      .then((raw: RawAnnotation | { ok: false; error: string }) => {
        if ('ok' in raw && raw.ok === false) {
          setLoadStatus('error');
          setLoadError((raw as { error: string }).error ?? 'Not found');
          return;
        }
        const migrated = migrateAnnotation(raw as RawAnnotation);
        setData(annotationToPreview(migrated));
        setFields(getTogglesFromFrontmatter(migrated.frontmatter));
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
  }, [annotationId, pageConfig.apiUrl, pageConfig.projectRoot]);

  function handleSend() {
    if (!pageConfig.apiUrl || !annotationFilePath) return;

    setSendStatus('sending');
    setSendMessage('');

    void browser.runtime
      .sendMessage({
        type: 'launch-claude',
        apiUrl: pageConfig.apiUrl,
        annotationFilePath,
        claudeOptions,
      })
      .then((data: { ok: boolean; message?: string; error?: string }) => {
        if (data.ok) {
          setSendStatus('sent');
          setSendMessage(data.message ?? 'Sent successfully');
        } else {
          setSendStatus('error');
          setSendMessage(data.error ?? 'Unknown error');
        }
      })
      .catch((err: unknown) => {
        setSendStatus('error');
        setSendMessage(String(err));
      });
  }

  // Loading state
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
          <h1 className="text-lg font-semibold">Send to Claude Code</h1>
        </div>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  // Error state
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
          <h1 className="text-lg font-semibold">Send to Claude Code</h1>
        </div>
        <div className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 break-all dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {loadError}
        </div>
      </div>
    );
  }

  const ancestorBreadcrumb = buildAncestorBreadcrumb(data);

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
        <h1 className="text-lg font-semibold">Send to Claude Code</h1>
      </div>

      {/* Metadata */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Details
      </h2>

      <div className="mb-3 flex gap-3">
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Status
          </label>
          <span className="block rounded border border-input bg-muted px-2 py-1.5 text-sm">
            {meta.status}
          </span>
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Type
          </label>
          <span className="block rounded border border-input bg-muted px-2 py-1.5 text-sm">
            {meta.type}
          </span>
        </div>
      </div>

      {meta.prompt && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Prompt
          </label>
          <p className="rounded border border-input bg-muted px-2 py-1.5 text-sm whitespace-pre-wrap">
            {meta.prompt}
          </p>
        </div>
      )}

      <hr className="my-4 border-border" />

      {/* Element Data — read-only, enabled fields only */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Element Data
      </h2>

      {fields.source && data.sourceLocation && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Source
          </label>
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
        </div>
      )}

      {fields.projectRoot && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Project Root
          </label>
          <code className="block rounded bg-muted px-2 py-1 text-sm break-all">
            {data.sourceLocation?.projectRoot ??
              pageConfig.projectRoot ??
              'Unknown'}
          </code>
        </div>
      )}

      {fields.selector && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Element Query Selector
          </label>
          <code className="block rounded bg-muted px-2 py-1 text-sm break-all">
            {data.selector}
          </code>
        </div>
      )}

      {fields.ancestors && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Ancestors
          </label>
          <code className="block rounded bg-muted px-2 py-1 text-xs break-all">
            {ancestorBreadcrumb}
          </code>
        </div>
      )}

      {fields.siblings && (data.previousSibling || data.nextSibling) && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Siblings
          </label>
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
        </div>
      )}

      {fields.attributes && Object.keys(data.attributes).length > 0 && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Attributes
          </label>
          <div className="rounded bg-muted px-2 py-1 text-xs">
            {Object.entries(data.attributes).map(([key, value]) => (
              <div key={key} className="flex gap-1">
                <span className="font-medium">{key}:</span>
                <span className="break-all text-muted-foreground">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {fields.textContent && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Text Content
          </label>
          <p className="rounded bg-muted px-2 py-1 text-xs break-all">
            {data.textContent}
          </p>
        </div>
      )}

      {fields.boundingRect && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Bounding Rect
          </label>
          <code className="block rounded bg-muted px-2 py-1 text-xs">
            {data.rect.width.toFixed(0)}x{data.rect.height.toFixed(0)} @ (
            {data.rect.x.toFixed(0)}, {data.rect.y.toFixed(0)})
          </code>
        </div>
      )}

      {fields.outerHTML && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            outerHTML
          </label>
          <pre className="max-h-40 overflow-auto rounded bg-muted px-2 py-1 text-xs break-all whitespace-pre-wrap">
            {data.outerHTML}
          </pre>
        </div>
      )}

      <hr className="my-4 border-border" />

      {/* Claude Code Options */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Claude Code Options
      </h2>
      <div className="mb-4">
        <ClaudeOptionsControls
          options={claudeOptions}
          onChange={setClaudeOptions}
        />
      </div>

      {/* Send status messages */}
      {sendStatus === 'sent' && (
        <div className="mb-3 rounded border border-green-200 bg-green-50 px-2 py-1.5 text-xs text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">
          {sendMessage}
        </div>
      )}

      {sendStatus === 'error' && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {sendMessage}
        </div>
      )}

      <Button
        className="w-full"
        onClick={handleSend}
        disabled={
          sendStatus === 'sending' ||
          sendStatus === 'sent' ||
          !annotationFilePath
        }
      >
        <Send className="size-4" />
        {sendStatus === 'sending'
          ? 'Sending...'
          : sendStatus === 'sent'
            ? 'Sent'
            : 'Confirm and Send'}
      </Button>
    </div>
  );
}

function buildAncestorBreadcrumb(data: PreviewData): string {
  const parts = data.ancestors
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
