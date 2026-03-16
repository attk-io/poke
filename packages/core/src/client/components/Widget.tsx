import { Crosshair, FileText, Settings } from 'lucide-react';
import { Button } from './ui/button';

type WidgetProps = {
  onInspect: () => void;
  onAnnotations: () => void;
  onSettings: () => void;
};

export function Widget({ onInspect, onAnnotations, onSettings }: WidgetProps) {
  return (
    <div
      style={{ pointerEvents: 'auto' }}
      className="flex items-center gap-0.5 overflow-hidden rounded-md border border-border bg-background shadow-[0_1px_8px_-2px_rgba(0,0,0,0.08),0_2px_4px_-2px_rgba(0,0,0,0.04)]"
    >
      <div className="w-1 self-stretch bg-primary" />
      <div className="flex items-center gap-0.5 px-1 py-1">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onInspect}
          title="Inspect element"
          className="hover:text-primary"
        >
          <Crosshair className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onAnnotations}
          title="Annotations"
          className="hover:text-primary"
        >
          <FileText className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onSettings}
          title="Settings"
          className="hover:text-primary"
        >
          <Settings className="size-4" />
        </Button>
      </div>
    </div>
  );
}
