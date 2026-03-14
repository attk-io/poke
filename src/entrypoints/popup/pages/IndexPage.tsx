import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PageConfig, AnnotationSummary } from '../types';

type IndexPageProps = {
  pageConfig: PageConfig;
  onBack: () => void;
  onSelect: (id: string) => void;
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
  };
}

export function IndexPage({ pageConfig, onBack, onSelect }: IndexPageProps) {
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
        <div className="max-h-80 space-y-1.5 overflow-y-auto">
          {annotations.map((a) => (
            <button
              key={a.id}
              className="w-full rounded border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-accent"
              onClick={() => onSelect(a.id)}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{a.id}</span>
                <span className="text-xs text-muted-foreground">
                  &lt;{a.tagName}&gt;
                </span>
              </div>
              {a.sourceFile && (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {a.sourceFile}
                  {a.sourceLine != null && `:${a.sourceLine}`}
                </div>
              )}
              {a.createdAt && (
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(a.createdAt).toLocaleDateString()}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
