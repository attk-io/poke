import { useEffect, useState } from 'react';
import { ArrowLeft, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PageConfig, AnnotationSummary } from '../types';

type IndexPageProps = {
  pageConfig: PageConfig;
  onBack: () => void;
  onSelect: (id: string) => void;
  onSettings: () => void;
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
  };
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'complete') {
    return (
      <span className="inline-flex items-center rounded-full border border-purple-300 bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 dark:border-purple-700 dark:bg-purple-950 dark:text-purple-300">
        Complete
      </span>
    );
  }
  if (status === 'canceled') {
    return (
      <span className="inline-flex items-center rounded-full border border-gray-300 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-400">
        Canceled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-green-300 bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-700 dark:border-green-700 dark:bg-green-950 dark:text-green-300">
      Open
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  if (type === 'enhancement') {
    return (
      <span className="inline-flex items-center rounded-full border border-blue-300 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-300">
        Enhancement
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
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
      className="w-full rounded border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-accent"
      onClick={() => onSelect(annotation.id)}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{annotation.id}</span>
        <span className="text-xs text-muted-foreground">
          &lt;{annotation.tagName}&gt;
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <StatusBadge status={annotation.status ?? 'open'} />
        {annotation.type && <TypeBadge type={annotation.type} />}
      </div>
      {annotation.sourceFile && (
        <div className="mt-1 text-xs text-muted-foreground">
          {annotation.sourceFile}
          {annotation.sourceLine != null && `:${annotation.sourceLine}`}
        </div>
      )}
      {annotation.createdAt && (
        <div className="mt-0.5 text-xs text-muted-foreground">
          {new Date(annotation.createdAt).toLocaleDateString()}
        </div>
      )}
    </button>
  );
}

export function IndexPage({
  pageConfig,
  onBack,
  onSelect,
  onSettings,
}: IndexPageProps) {
  const [annotations, setAnnotations] = useState<AnnotationSummary[]>([]);
  const configMissing = !pageConfig.apiUrl || !pageConfig.projectRoot;
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    configMissing ? 'error' : 'loading',
  );
  const [error, setError] = useState(
    configMissing ? 'DevInspector plugin not detected' : '',
  );

  useEffect(() => {
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    void browser.runtime
      .sendMessage({
        type: 'list-annotations',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
      })
      .then((data: RawAnnotation[] | { ok: false; error: string }) => {
        if (!Array.isArray(data)) {
          setStatus('error');
          setError((data as { error: string }).error ?? 'Failed to load');
          return;
        }
        setAnnotations(data.map(toSummary));
        setStatus('loaded');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(String(err));
      });
  }, [pageConfig.apiUrl, pageConfig.projectRoot]);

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
        <h1 className="text-lg font-semibold">Annotations</h1>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto size-7"
          onClick={onSettings}
          title="Settings"
        >
          <Settings className="size-4" />
        </Button>
      </div>

      {status === 'loading' && (
        <p className="text-sm text-muted-foreground">Loading...</p>
      )}

      {status === 'error' && (
        <div className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {status === 'loaded' && annotations.length === 0 && (
        <p className="text-sm text-muted-foreground">No annotations found.</p>
      )}

      {status === 'loaded' && annotations.length > 0 && (
        <div className="max-h-80 space-y-4 overflow-y-auto">
          {openAnnotations.length > 0 && (
            <div>
              <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Open
              </h2>
              <div className="space-y-1.5">
                {openAnnotations.map((a) => (
                  <AnnotationCard
                    key={a.id}
                    annotation={a}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            </div>
          )}

          {completedAnnotations.length > 0 && (
            <div>
              <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Closed
              </h2>
              <div className="space-y-1.5">
                {completedAnnotations.map((a) => (
                  <AnnotationCard
                    key={a.id}
                    annotation={a}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
