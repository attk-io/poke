import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Crosshair,
  SlidersVertical,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import * as api from '../api';
import type { AnnotationSummary } from '../types';

type IndexPageProps = {
  onBack?: () => void;
  onSelect: (id: string) => void;
  onSettings: () => void;
  onInspect: () => void;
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

function AnnotationCard({
  annotation,
  onSelect,
}: {
  annotation: AnnotationSummary;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      data-slot="annotation-card"
      className="group w-full rounded-lg border border-transparent px-2 py-2.5 text-left transition-colors"
      onClick={() => onSelect(annotation.id)}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-foreground group-hover:text-primary">
          {annotation.id}
        </span>
        <div className="flex items-center gap-1.5">
          <StatusBadge status={annotation.status ?? 'open'} />
          {annotation.type && <TypeBadge type={annotation.type} />}
        </div>
      </div>
      {annotation.prompt && (
        <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
          {annotation.prompt}
        </p>
      )}
      {annotation.sourceFile && (
        <div className="mt-1.5 text-xs text-muted-foreground">
          {annotation.sourceFile}
          {annotation.sourceLine != null && `:${annotation.sourceLine}`}
        </div>
      )}
      {annotation.createdAt && (
        <div className="mt-0.5 text-[11px] text-muted-foreground/70">
          {new Date(annotation.createdAt).toLocaleDateString()}{' '}
          {new Date(annotation.createdAt).toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
          })}
        </div>
      )}
    </button>
  );
}

function SectionHeading({
  children,
  count,
  collapsed,
  onToggle,
}: {
  children: React.ReactNode;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="mb-1 flex w-full items-center gap-3 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground"
      onClick={onToggle}
    >
      <ChevronRight
        className={`size-3 transition-transform ${collapsed ? '' : 'rotate-90'}`}
      />
      <span>
        {children} ({count})
      </span>
      <span className="h-px flex-1 bg-border" />
    </button>
  );
}

export function IndexPage({
  onBack,
  onSelect,
  onSettings,
  onInspect,
}: IndexPageProps) {
  const [annotations, setAnnotations] = useState<AnnotationSummary[]>([]);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [error, setError] = useState('');
  const [openCollapsed, setOpenCollapsed] = useState(false);
  const [closedCollapsed, setClosedCollapsed] = useState(true);

  useEffect(() => {
    api
      .listAnnotations()
      .then((data) => {
        if (!Array.isArray(data)) {
          setStatus('error');
          setError((data as { error: string }).error ?? 'Failed to load');
          return;
        }
        setAnnotations((data as RawAnnotation[]).map(toSummary));
        setStatus('loaded');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(String(err));
      });
  }, []);

  const sortedByNewest = [...annotations].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const openAnnotations = sortedByNewest.filter(
    (a) => !a.status || a.status === 'open',
  );
  const completedAnnotations = sortedByNewest.filter(
    (a) => a.status === 'complete' || a.status === 'canceled',
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 pt-6">
        <div className="mb-5 flex items-center gap-2">
          {onBack && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 hover:text-primary"
              onClick={onBack}
              title="Back"
            >
              <ArrowLeft className="size-4" />
            </Button>
          )}
          <h1 className="font-display text-xl text-foreground">Annotations</h1>
        </div>

        {status === 'loading' && (
          <p className="text-sm text-muted-foreground">Loading...</p>
        )}

        {status === 'error' && (
          <div className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        {status === 'loaded' && annotations.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No annotations yet.
          </p>
        )}

        {status === 'loaded' && annotations.length > 0 && (
          <div className="space-y-5">
            <div>
              <SectionHeading
                count={openAnnotations.length}
                collapsed={openCollapsed}
                onToggle={() => setOpenCollapsed((v) => !v)}
              >
                Open
              </SectionHeading>
              {!openCollapsed &&
                (openAnnotations.length > 0 ? (
                  <div className="space-y-1">
                    {openAnnotations.map((a) => (
                      <AnnotationCard
                        key={a.id}
                        annotation={a}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No open annotations
                  </p>
                ))}
            </div>

            <div>
              <SectionHeading
                count={completedAnnotations.length}
                collapsed={closedCollapsed}
                onToggle={() => setClosedCollapsed((v) => !v)}
              >
                Closed
              </SectionHeading>
              {!closedCollapsed &&
                (completedAnnotations.length > 0 ? (
                  <div className="space-y-1">
                    {completedAnnotations.map((a) => (
                      <AnnotationCard
                        key={a.id}
                        annotation={a}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No closed annotations
                  </p>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-border px-5 py-4">
        <Button onClick={onInspect} className="flex-1">
          <Crosshair className="size-4" />
          Inspect Element
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={onSettings}
          title="Settings"
        >
          <SlidersVertical className="size-4" />
        </Button>
      </div>
    </div>
  );
}
