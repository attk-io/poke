import { useEffect, useState } from 'react';
import { ArrowLeft, SquareTerminal } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ClaudeOptionsControls } from '../components/ClaudeOptionsControls';
import * as api from '../api';
import type { ClaudeOptions, AnnotationSummary } from '../types';

type BatchSendConfirmPageProps = {
  annotationIds: string[];
  onBack: () => void;
};

type RawAnnotation = {
  id: string;
  frontmatter: Record<string, unknown>;
  body: string;
};

function toSummary(raw: RawAnnotation): AnnotationSummary {
  const fm = raw.frontmatter;
  const source = fm.source as Record<string, unknown> | undefined;
  return {
    id: raw.id,
    tagName: (fm.tag_name as string) ?? '',
    selector: (fm.selector as string) ?? '',
    sourceFile: source?.file as string | undefined,
    sourceLine: source?.line != null ? Number(source.line) : undefined,
    componentName: source?.component as string | undefined,
    createdAt: (fm.created_at as string) ?? '',
    status: (fm.status as string) ?? 'open',
    type: (fm.type as string) ?? undefined,
    prompt: (fm.prompt as string) ?? undefined,
  };
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'complete') {
    return (
      <span className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-[oklch(0.55_0.15_300)]/10 text-[oklch(0.55_0.15_300)] ring-1 ring-inset ring-[oklch(0.55_0.15_300)]/20">
        Complete
      </span>
    );
  }
  if (status === 'canceled') {
    return (
      <span className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/60 ring-1 ring-inset ring-border/60">
        Canceled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-[oklch(0.45_0.15_145)]/10 text-[oklch(0.45_0.15_145)] ring-1 ring-inset ring-[oklch(0.45_0.15_145)]/20">
      Open
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  if (type === 'enhancement') {
    return (
      <span className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-[oklch(0.55_0.15_250)]/10 text-[oklch(0.55_0.15_250)] ring-1 ring-inset ring-[oklch(0.55_0.15_250)]/20">
        Enhancement
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-destructive ring-1 ring-inset ring-destructive/20">
      Bug
    </span>
  );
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

export function BatchSendConfirmPage({
  annotationIds,
  onBack,
}: BatchSendConfirmPageProps) {
  const [annotations, setAnnotations] = useState<AnnotationSummary[]>([]);
  const [claudeOptions, setClaudeOptions] = useState<ClaudeOptions | null>(
    null,
  );

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState('');
  const [sendStatus, setSendStatus] = useState<
    'idle' | 'sending' | 'sent' | 'error'
  >('idle');
  const [sendMessage, setSendMessage] = useState('');

  // Load settings defaults
  useEffect(() => {
    api
      .getSettings()
      .then((data: unknown) => {
        const d = data as { settings?: { claude?: ClaudeOptions }; ok?: false };
        if (d.ok === false) return;
        if (d.settings?.claude) {
          setClaudeOptions(d.settings.claude);
        }
      })
      .catch(() => {});
  }, []);

  // Load all annotations
  useEffect(() => {
    api
      .listAnnotations()
      .then((data) => {
        if (!Array.isArray(data)) {
          setLoadStatus('error');
          setLoadError('Failed to load annotations');
          return;
        }
        const allSummaries = (data as RawAnnotation[]).map(toSummary);
        const idSet = new Set(annotationIds);
        const selected = allSummaries.filter((a) => idSet.has(a.id));
        // Preserve the order of annotationIds
        const ordered = annotationIds
          .map((id) => selected.find((a) => a.id === id))
          .filter((a): a is AnnotationSummary => a !== undefined);
        setAnnotations(ordered);
        setLoadStatus('loaded');
      })
      .catch((err: unknown) => {
        setLoadStatus('error');
        setLoadError(String(err));
      });
  }, [annotationIds]);

  function handleSend() {
    setSendStatus('sending');
    setSendMessage('');

    api
      .launchClaudeBatch(annotationIds, claudeOptions ?? undefined)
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

  const header = (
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
      <h1 className="font-display text-xl text-foreground">
        Send {annotationIds.length} to Claude
      </h1>
    </div>
  );

  if (loadStatus === 'loading') {
    return (
      <div className="overflow-y-auto px-5 py-6">
        {header}
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div className="overflow-y-auto px-5 py-6">
        {header}
        <StatusMessage variant="error">{loadError}</StatusMessage>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto px-5 py-6">
      {header}

      <SectionHeading>
        Selected Annotations ({annotations.length})
      </SectionHeading>

      <div className="mb-4 space-y-2">
        {annotations.map((a, i) => (
          <div
            key={a.id}
            className="rounded-lg border border-border bg-muted/30 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {i + 1}.
              </span>
              <span className="flex-1 truncate text-sm font-medium text-foreground">
                {a.id}
              </span>
              <div className="flex items-center gap-1.5">
                <StatusBadge status={a.status ?? 'open'} />
                {a.type && <TypeBadge type={a.type} />}
              </div>
            </div>
            {a.prompt && (
              <p className="mt-1 line-clamp-2 pl-5 text-xs text-muted-foreground">
                {a.prompt}
              </p>
            )}
          </div>
        ))}
      </div>

      <SectionHeading>Claude Code Options</SectionHeading>
      <div className="mb-5">
        {claudeOptions ? (
          <ClaudeOptionsControls
            options={claudeOptions}
            onChange={setClaudeOptions}
          />
        ) : (
          <p className="text-xs text-muted-foreground">Loading options...</p>
        )}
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
        <SquareTerminal className="size-4" />
        {sendStatus === 'sending'
          ? 'Sending...'
          : sendStatus === 'sent'
            ? 'Sent'
            : 'Confirm and Send'}
      </Button>
    </div>
  );
}
