import { useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Sheet, SheetContent, SheetClose } from './ui/sheet';

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  side?: 'left' | 'right';
};

export function Drawer({ open, onClose, children, side }: DrawerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={containerRef}>
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose();
        }}
        modal={false}
      >
        <SheetContent container={containerRef} side={side}>
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <span className="font-display text-[11px] font-normal uppercase tracking-[0.15em] text-muted-foreground">
              DevInspector
            </span>
            <SheetClose
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Close"
                  className="hover:text-primary"
                >
                  <X className="size-4" />
                </Button>
              }
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
