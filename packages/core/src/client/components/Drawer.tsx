import { X } from 'lucide-react';
import { Button } from './ui/button';

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export function Drawer({ open, onClose, children }: DrawerProps) {
  if (!open) return null;

  return (
    <div
      style={{ pointerEvents: 'auto' }}
      className="fixed top-0 right-0 bottom-0 flex w-[400px] flex-col border-l border-border bg-background shadow-2xl"
    >
      <div className="flex items-center justify-end p-2">
        <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
          <X className="size-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
