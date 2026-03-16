import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export function Drawer({ open, onClose, children }: DrawerProps) {
  const [visible, setVisible] = useState(false);
  const [animating, setAnimating] = useState(false);

  // Render-time state sync (avoids setState inside effect body)
  if (open && !visible) {
    setVisible(true);
  }
  if (!open && animating) {
    setAnimating(false);
  }

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setAnimating(true));
      });
    } else {
      const timer = setTimeout(() => setVisible(false), 280);
      return () => clearTimeout(timer);
    }
  }, [open]);

  if (!visible) return null;

  return (
    <div
      style={{
        pointerEvents: 'auto',
        transform: animating ? 'translateX(0)' : 'translateX(100%)',
        boxShadow: animating
          ? '-8px 0 32px -12px rgba(0,0,0,0.08), -2px 0 8px -4px rgba(0,0,0,0.03)'
          : 'none',
        transition:
          'transform 280ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 280ms ease',
      }}
      className="fixed top-0 right-0 bottom-0 flex w-[400px] flex-col border-l border-border bg-background"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <span className="font-display text-[11px] font-normal uppercase tracking-[0.15em] text-muted-foreground">
          DevInspector
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          title="Close"
          className="hover:text-primary"
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
