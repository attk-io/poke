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
      className="flex items-center gap-1 rounded-lg border border-border bg-background p-1 shadow-lg"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onInspect}
        title="Inspect element"
      >
        <Crosshair className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onAnnotations}
        title="Annotations"
      >
        <FileText className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onSettings}
        title="Settings"
      >
        <Settings className="size-4" />
      </Button>
    </div>
  );
}
