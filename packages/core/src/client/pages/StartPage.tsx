import { Crosshair, FileText, Settings } from 'lucide-react';
import { Button } from '../components/ui/button';

type StartPageProps = {
  onInspect: () => void;
  onAnnotations: () => void;
  onSettings: () => void;
};

export function StartPage({
  onInspect,
  onAnnotations,
  onSettings,
}: StartPageProps) {
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-lg font-semibold">DevInspector</h1>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={onSettings}
          title="Settings"
        >
          <Settings className="size-4" />
        </Button>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Click the button below, then click any element on the page to inspect
        it.
      </p>
      <div className="flex flex-col gap-2">
        <Button onClick={onInspect} className="w-full">
          <Crosshair className="size-4" />
          Inspect element
        </Button>
        <Button variant="outline" className="w-full" onClick={onAnnotations}>
          <FileText className="size-4" />
          Annotations
        </Button>
      </div>
    </div>
  );
}
