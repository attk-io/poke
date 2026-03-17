import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Crosshair,
  SquareTerminal,
  SlidersVertical,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import * as api from '../api';
import type { AnnotationSummary } from '../types';

type IndexPageProps = {
  onBack?: () => void;
  onSelect: (id: string) => void;
  onSettings: () => void;
  onInspect: () => void;
  onBatchSend: (ids: string[]) => void;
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
  selected,
  onToggle,
}: {
  annotation: AnnotationSummary;
  onSelect: (id: string) => void;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      data-slot="annotation-card"
      className={`group flex w-full items-start gap-2 rounded-lg border px-2 py-2.5 text-left transition-colors ${
        selected ? 'border-primary/30 bg-primary/5' : 'border-transparent'
      }`}
    >
      <label
        className="mt-0.5 flex shrink-0 cursor-pointer items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          className="size-3 cursor-pointer rounded border-border accent-primary"
        />
      </label>
      <button
        className="min-w-0 flex-1 text-left"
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
    </div>
  );
}

function SectionHeading({
  children,
  count,
  collapsed,
  onToggle,
  allSelected,
  someSelected,
  onSelectAll,
}: {
  children: React.ReactNode;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  allSelected: boolean;
  someSelected: boolean;
  onSelectAll: () => void;
}) {
  const checkboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);

  return (
    <div className="mb-1 flex w-full items-center gap-2 px-2 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
      {count > 0 && (
        <label
          className="flex shrink-0 cursor-pointer items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            ref={checkboxRef}
            type="checkbox"
            checked={allSelected && count > 0}
            onChange={onSelectAll}
            className="size-3 cursor-pointer rounded border-border accent-primary"
          />
        </label>
      )}
      <button
        type="button"
        className="flex flex-1 items-center gap-3"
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
    </div>
  );
}

function DeleteConfirmDialog({
  count,
  onConfirm,
  onCancel,
  deleting,
}: {
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
  deleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 w-full max-w-sm rounded-lg border border-border bg-background p-5 shadow-lg">
        <h2 className="mb-2 text-sm font-medium text-foreground">
          Delete {count} annotation{count !== 1 ? 's' : ''}?
        </h2>
        <p className="mb-4 text-xs text-muted-foreground">
          This cannot be undone. The annotation file{count !== 1 ? 's' : ''}{' '}
          will be permanently deleted.
        </p>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function IndexPage({
  onBack,
  onSelect,
  onSettings,
  onInspect,
  onBatchSend,
}: IndexPageProps) {
  const [annotations, setAnnotations] = useState<AnnotationSummary[]>([]);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [error, setError] = useState('');
  const [openCollapsed, setOpenCollapsed] = useState(false);
  const [closedCollapsed, setClosedCollapsed] = useState(true);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);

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
        setSelectedIds(new Set());
        setStatus('loaded');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setError(String(err));
      });
  }, []);

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectAll(ids: string[]) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }

  function deselectAll(ids: string[]) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
  }

  function handleDeleteConfirm() {
    if (!deleteConfirm) return;
    setDeleting(true);
    api
      .deleteAnnotations(deleteConfirm)
      .then((result) => {
        if (result.ok && result.deleted) {
          const deletedSet = new Set(result.deleted);
          setAnnotations((prev) => prev.filter((a) => !deletedSet.has(a.id)));
          setSelectedIds(new Set());
        }
        setDeleteConfirm(null);
        setDeleting(false);
      })
      .catch(() => {
        setDeleteConfirm(null);
        setDeleting(false);
      });
  }

  const sortedByNewest = [...annotations].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const openAnnotations = sortedByNewest.filter(
    (a) => !a.status || a.status === 'open',
  );
  const completedAnnotations = sortedByNewest.filter(
    (a) => a.status === 'complete' || a.status === 'canceled',
  );

  const openIds = openAnnotations.map((a) => a.id);
  const closedIds = completedAnnotations.map((a) => a.id);
  const someOpenSelected =
    openIds.length > 0 && openIds.some((id) => selectedIds.has(id));
  const allOpenSelected =
    openIds.length > 0 && openIds.every((id) => selectedIds.has(id));
  const someClosedSelected =
    closedIds.length > 0 && closedIds.some((id) => selectedIds.has(id));
  const allClosedSelected =
    closedIds.length > 0 && closedIds.every((id) => selectedIds.has(id));

  const hasSelection = selectedIds.size > 0;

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
                allSelected={allOpenSelected}
                someSelected={someOpenSelected}
                onSelectAll={() => {
                  if (allOpenSelected) {
                    deselectAll(openIds);
                  } else {
                    selectAll(openIds);
                  }
                }}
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
                        selected={selectedIds.has(a.id)}
                        onToggle={() => toggleSelection(a.id)}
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
                allSelected={allClosedSelected}
                someSelected={someClosedSelected}
                onSelectAll={() => {
                  if (allClosedSelected) {
                    deselectAll(closedIds);
                  } else {
                    selectAll(closedIds);
                  }
                }}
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
                        selected={selectedIds.has(a.id)}
                        onToggle={() => toggleSelection(a.id)}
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

      {/* Action bar */}
      <div className="flex shrink-0 items-center gap-2 border-t border-border px-5 py-4">
        {hasSelection ? (
          <>
            <span className="text-xs text-muted-foreground">
              {selectedIds.size} selected
            </span>
            <div className="flex-1" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => onBatchSend([...selectedIds])}
            >
              <SquareTerminal className="size-3.5" />
              Send to Claude
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDeleteConfirm([...selectedIds])}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={() => setSelectedIds(new Set())}
              title="Clear selection"
            >
              <X className="size-3.5" />
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onInspect} className="flex-1">
              <Crosshair className="size-4" />
              Select Element
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onSettings}
              title="Settings"
            >
              <SlidersVertical className="size-4" />
            </Button>
          </>
        )}
      </div>

      {/* Delete confirmation dialog */}
      {deleteConfirm && (
        <DeleteConfirmDialog
          count={deleteConfirm.length}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteConfirm(null)}
          deleting={deleting}
        />
      )}
    </div>
  );
}
