import { Crosshair } from 'lucide-react';
import { Button } from './ui/button';
import type { WidgetAnchor } from '../types';

type WidgetProps = {
  onOpen: () => void;
  anchor?: WidgetAnchor;
};

function anchorSide(anchor: WidgetAnchor): 'left' | 'right' | 'center' {
  if (anchor.includes('left')) return 'left';
  if (anchor.includes('right')) return 'right';
  return 'center';
}

export function Widget({ onOpen, anchor = 'bottom right' }: WidgetProps) {
  const side = anchorSide(anchor);
  const showLeftHighlight = side === 'right' || side === 'center';
  const showRightHighlight = side === 'left' || side === 'center';

  return (
    <div
      style={{
        pointerEvents: 'auto',
        backgroundColor: 'var(--panel-bg, var(--background))',
        borderTop: '1px solid var(--depth-highlight, #fff)',
        borderBottom: '1px solid var(--depth-shadow, rgba(0,0,0,0.13))',
        borderLeft: showLeftHighlight
          ? '1px solid var(--depth-highlight, #fff)'
          : '1px solid var(--depth-shadow, rgba(0,0,0,0.13))',
        borderRight: showRightHighlight
          ? '1px solid var(--depth-highlight, #fff)'
          : '1px solid var(--depth-shadow, rgba(0,0,0,0.13))',
        boxShadow:
          '0 4px 16px -4px rgba(0,0,0,0.10), 0 2px 6px -2px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.06)',
      }}
      className="flex items-center gap-0.5 overflow-hidden rounded-md"
    >
      {showLeftHighlight && <div className="w-1 self-stretch bg-primary" />}
      <div className="flex items-center gap-0.5 px-1 py-1">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpen}
          title="Open DevInspector"
          className="hover:text-primary"
        >
          <Crosshair className="size-4" />
        </Button>
      </div>
      {showRightHighlight && <div className="w-1 self-stretch bg-primary" />}
    </div>
  );
}
