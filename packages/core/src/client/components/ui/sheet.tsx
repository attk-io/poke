import * as React from 'react';
import { Dialog } from '@base-ui-components/react/dialog';

import { cn } from '../../lib/utils';

function Sheet({
  children,
  ...props
}: React.ComponentProps<typeof Dialog.Root>) {
  return <Dialog.Root {...props}>{children}</Dialog.Root>;
}

function SheetContent({
  className,
  container,
  children,
  ...props
}: React.ComponentProps<typeof Dialog.Popup> & {
  container?: HTMLElement | ShadowRoot | React.RefObject<HTMLElement | null>;
}) {
  return (
    <Dialog.Portal container={container}>
      <Dialog.Popup
        data-slot="sheet-content"
        className={cn(
          'pointer-events-auto fixed inset-y-0 right-0 flex w-[400px] flex-col',
          'data-[open]:animate-in data-[closed]:animate-out data-[closed]:slide-out-to-right data-[open]:slide-in-from-right',
          className,
        )}
        style={{
          backgroundColor: 'var(--panel-bg)',
          borderLeft: '1px solid var(--depth-highlight, #fff)',
          borderRight: '1px solid var(--depth-shadow, rgba(0,0,0,0.13))',
          boxShadow:
            '-8px 0 32px -12px rgba(0,0,0,0.08), -2px 0 8px -4px rgba(0,0,0,0.03)',
          animationDuration: '280ms',
          animationTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        {...props}
      >
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

function SheetClose({
  children,
  ...props
}: React.ComponentProps<typeof Dialog.Close>) {
  return <Dialog.Close {...props}>{children}</Dialog.Close>;
}

export { Sheet, SheetContent, SheetClose };
