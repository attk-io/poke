import { useEffect, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ClaudeOptionsControls } from '../components/ClaudeOptionsControls';
import * as api from '../api';
import type { ClaudeOptions, PageConfig } from '../types';
import { CLAUDE_DEFAULTS } from '../types';
import {
  type AnnotationFieldToggles,
  type AnnotationMeta,
  DEFAULT_ANNOTATION_META,
  DEFAULT_FIELD_TOGGLES,
  type AnnotationStatus,
  type AnnotationType,
} from '../lib/serialize-annotation';
import {
  migrateAnnotation,
  getTogglesFromFrontmatter,
  type RawAnnotation,
} from '../lib/migrate-annotation';

type SendConfirmPageProps = {
  annotationId: string;
  pageConfig: PageConfig;
  onBack: () => void;
};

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
      if (m)
        rect = {
          x: Number(m[1]),
          y: Number(m[2]),
          width: Number(m[3]),
          height: Number(m[4]),
        };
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
  variant: 'success' | 'error';
  children: React.ReactNode;
}) {
  return (
    <div
      className={`mb-3 border-l-2 px-3 py-2 text-xs ${
        variant === 'success'
          ? 'border-primary bg-brand-light/40 text-brand-muted dark:border-primary dark:bg-primary/10 dark:text-primary'
          : 'border-destructive bg-destructive/5 text-destructive'
      }`}
    >
      {children}
    </div>
  );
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

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState('');
  const [sendStatus, setSendStatus] = useState<
    'idle' | 'sending' | 'sent' | 'error'
  >('idle');
  const [sendMessage, setSendMessage] = useState('');

  const annotationFilePath = `${pageConfig.projectRoot}/.devinspector/annotations/${annotationId}.md`;

  // Load settings defaults
  useEffect(() => {
    api
      .getSettings()
      .then((data: unknown) => {
        const d = data as { settings?: { claude?: ClaudeOptions }; ok?: false };
        if (d.ok === false) return;
        if (d.settings?.claude) {
          setClaudeOptions({ ...CLAUDE_DEFAULTS, ...d.settings.claude });
        }
      })
      .catch(() => {});
  }, []);

  // Load annotation
  useEffect(() => {
    api
      .getAnnotation(annotationId)
      .then((raw: unknown) => {
        const r = raw as RawAnnotation | { ok: false; error: string };
        if ('ok' in r && r.ok === false) {
          setLoadStatus('error');
          setLoadError((r as { error: string }).error ?? 'Not found');
          return;
        }
        const migrated = migrateAnnotation(r as RawAnnotation);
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
  }, [annotationId]);

  function handleSend() {
    setSendStatus('sending');
    setSendMessage('');

    api
      .launchClaude(annotationFilePath, claudeOptions)
      .then((data) => {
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

  if (loadStatus === 'loading') {
    return (
      <div className="px-5 py-6">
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
          <h1 className="font-display text-xl text-foreground">
            Send to Claude
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error' || !data) {
    return (
      <div className="px-5 py-6">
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
          <h1 className="font-display text-xl text-foreground">
            Send to Claude
          </h1>
        </div>
        <StatusMessage variant="error">{loadError}</StatusMessage>
      </div>
    );
  }

  const ancestorBreadcrumb = buildAncestorBreadcrumb(data);

  return (
    <div className="px-5 py-6">
      <div className="mb-5 flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-7 hover:text-primary"
          onClick={onBack}
          title="Back"
        >
          <ArrowLeft className="size-4" />
        </Button>
        <h1 className="font-display text-xl text-foreground">Send to Claude</h1>
      </div>

      <SectionHeading>Details</SectionHeading>

      <div className="mb-3.5 flex gap-3">
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Status
          </label>
          <span className="block rounded border border-input bg-muted px-2.5 py-1.5 text-sm capitalize">
            {meta.status}
          </span>
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Type
          </label>
          <span className="block rounded border border-input bg-muted px-2.5 py-1.5 text-sm capitalize">
            {meta.type}
          </span>
        </div>
      </div>

      {meta.prompt && (
        <div className="mb-3.5">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Prompt
          </label>
          <p className="rounded border border-input bg-muted px-2.5 py-2 text-sm whitespace-pre-wrap">
            {meta.prompt}
          </p>
        </div>
      )}

      <SectionHeading>Element Data</SectionHeading>

      {fields.source && data.sourceLocation && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Source
          </label>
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
        </div>
      )}

      {fields.projectRoot && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Project Root
          </label>
          <code className="block rounded bg-muted px-2.5 py-1.5 text-sm break-all">
            {data.sourceLocation?.projectRoot ??
              pageConfig.projectRoot ??
              'Unknown'}
          </code>
        </div>
      )}

      {fields.selector && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Element Query Selector
          </label>
          <code className="block rounded bg-muted px-2.5 py-1.5 text-sm break-all">
            {data.selector}
          </code>
        </div>
      )}

      {fields.ancestors && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Ancestors
          </label>
          <code className="block rounded bg-muted px-2.5 py-1.5 text-xs break-all">
            {ancestorBreadcrumb}
          </code>
        </div>
      )}

      {fields.siblings && (data.previousSibling || data.nextSibling) && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Siblings
          </label>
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
        </div>
      )}

      {fields.attributes && Object.keys(data.attributes).length > 0 && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Attributes
          </label>
          <div className="rounded bg-muted px-2.5 py-1.5 text-xs">
            {Object.entries(data.attributes).map(([key, value]) => (
              <div key={key} className="flex gap-1">
                <span className="font-medium text-foreground">{key}:</span>
                <span className="break-all text-muted-foreground">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {fields.textContent && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Text Content
          </label>
          <p className="rounded bg-muted px-2.5 py-1.5 text-xs break-all">
            {data.textContent}
          </p>
        </div>
      )}

      {fields.boundingRect && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Bounding Rect
          </label>
          <code className="block rounded bg-muted px-2.5 py-1.5 text-xs">
            {data.rect.width.toFixed(0)}x{data.rect.height.toFixed(0)} @ (
            {data.rect.x.toFixed(0)}, {data.rect.y.toFixed(0)})
          </code>
        </div>
      )}

      {fields.outerHTML && (
        <div className="mb-3">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            outerHTML
          </label>
          <pre className="max-h-40 overflow-auto rounded bg-muted px-2.5 py-1.5 text-xs break-all whitespace-pre-wrap">
            {data.outerHTML}
          </pre>
        </div>
      )}

      <SectionHeading>Claude Code Options</SectionHeading>
      <div className="mb-5">
        <ClaudeOptionsControls
          options={claudeOptions}
          onChange={setClaudeOptions}
        />
      </div>

      {sendStatus === 'sent' && (
        <StatusMessage variant="success">{sendMessage}</StatusMessage>
      )}
      {sendStatus === 'error' && (
        <StatusMessage variant="error">{sendMessage}</StatusMessage>
      )}

      <Button
        className="w-full"
        onClick={handleSend}
        disabled={sendStatus === 'sending' || sendStatus === 'sent'}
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
