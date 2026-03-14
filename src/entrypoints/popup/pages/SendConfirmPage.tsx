import { useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PageConfig } from '../types';

type SendConfirmPageProps = {
  annotationId: string;
  pageConfig: PageConfig;
  onBack: () => void;
};

export function SendConfirmPage({
  annotationId,
  pageConfig,
  onBack,
}: SendConfirmPageProps) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState('');

  function handleSend() {
    if (!pageConfig.apiUrl) return;

    setStatus('sending');
    setMessage('');

    void browser.runtime
      .sendMessage({
        type: 'launch-claude',
        apiUrl: pageConfig.apiUrl,
      })
      .then((data: { ok: boolean; message?: string; error?: string }) => {
        if (data.ok) {
          setStatus('sent');
          setMessage(data.message ?? 'Sent successfully');
        } else {
          setStatus('error');
          setMessage(data.error ?? 'Unknown error');
        }
      })
      .catch((err: unknown) => {
        setStatus('error');
        setMessage(String(err));
      });
  }

  return (
    <div className="w-[400px] p-4">
      <div className="mb-3 flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={onBack}
          title="Back"
        >
          <ArrowLeft className="size-4" />
        </Button>
        <h1 className="text-lg font-semibold">Send to Claude Code</h1>
      </div>

      <div className="mb-4 rounded border border-border bg-card px-3 py-2">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">
          Annotation
        </label>
        <span className="text-sm font-medium">{annotationId}</span>
      </div>

      {status === 'sent' && (
        <div className="mb-3 rounded border border-green-200 bg-green-50 px-2 py-1.5 text-xs text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">
          {message}
        </div>
      )}

      {status === 'error' && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {message}
        </div>
      )}

      <Button
        className="w-full"
        onClick={handleSend}
        disabled={status === 'sending' || status === 'sent'}
      >
        <Send className="size-4" />
        {status === 'sending'
          ? 'Sending...'
          : status === 'sent'
            ? 'Sent'
            : 'Send'}
      </Button>
    </div>
  );
}
