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
    <div className="px-5 py-6">
      <div className="mb-1 flex items-center justify-between">
        <h1 className="font-display text-2xl leading-tight text-foreground">
          Inspect
        </h1>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 hover:text-primary"
          onClick={onSettings}
          title="Settings"
        >
          <Settings className="size-4" />
        </Button>
      </div>
      <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
        Select any element on the page to capture its metadata and generate an
        annotation.
      </p>
      <div className="flex flex-col gap-2.5">
        <Button onClick={onInspect} className="w-full">
          <Crosshair className="size-4" />
          Inspect Element
        </Button>
        <Button variant="outline" className="w-full" onClick={onAnnotations}>
          <FileText className="size-4" />
          Annotations
        </Button>
      </div>
    </div>
  );
}
