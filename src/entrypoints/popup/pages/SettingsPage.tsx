import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClaudeOptionsControls } from '@/components/ClaudeOptionsControls';
import { CLAUDE_DEFAULTS, type ClaudeOptions } from '@/lib/claude-options';
import type { PageConfig } from '../types';

type SettingsPageProps = {
  pageConfig: PageConfig;
  onBack: () => void;
};

export function SettingsPage({ pageConfig, onBack }: SettingsPageProps) {
  const [terminal, setTerminal] = useState('');
  const [defaultTerminal, setDefaultTerminal] = useState('');
  const [claudeOptions, setClaudeOptions] = useState<ClaudeOptions>({
    ...CLAUDE_DEFAULTS,
  });
  const configMissing = !pageConfig.apiUrl || !pageConfig.projectRoot;

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    configMissing ? 'error' : 'loading',
  );
  const [loadError, setLoadError] = useState(
    configMissing ? 'DevInspector plugin not detected' : '',
  );

  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    void browser.runtime
      .sendMessage({
        type: 'get-settings',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
      })
      .then(
        (
          data:
            | {
                settings: { terminal: string; claude?: ClaudeOptions };
                defaults: { terminal: string };
              }
            | { ok: false; error: string },
        ) => {
          if ('ok' in data && data.ok === false) {
            setLoadStatus('error');
            setLoadError((data as { error: string }).error ?? 'Failed to load');
            return;
          }
          const result = data as {
            settings: { terminal: string; claude?: ClaudeOptions };
            defaults: { terminal: string };
          };
          setTerminal(result.settings.terminal);
          setDefaultTerminal(result.defaults.terminal);
          if (result.settings.claude) {
            setClaudeOptions({ ...CLAUDE_DEFAULTS, ...result.settings.claude });
          }
          setLoadStatus('loaded');
        },
      )
      .catch((err: unknown) => {
        setLoadStatus('error');
        setLoadError(String(err));
      });
  }, [pageConfig.apiUrl, pageConfig.projectRoot]);

  function clearSaveStatus() {
    if (saveStatus === 'saved' || saveStatus === 'error') {
      setSaveStatus('idle');
      setSaveMessage('');
    }
  }

  function handleSave() {
    if (!pageConfig.apiUrl || !pageConfig.projectRoot) return;

    setSaveStatus('saving');
    setSaveMessage('');

    void browser.runtime
      .sendMessage({
        type: 'save-settings',
        apiUrl: pageConfig.apiUrl,
        projectRoot: pageConfig.projectRoot,
        settings: { terminal, claude: claudeOptions },
      })
      .then((data: { ok: boolean; error?: string }) => {
        if (data.ok) {
          setSaveStatus('saved');
          setSaveMessage('Settings saved');
        } else {
          setSaveStatus('error');
          setSaveMessage(data.error ?? 'Unknown error');
        }
      })
      .catch((err: unknown) => {
        setSaveStatus('error');
        setSaveMessage(String(err));
      });
  }

  const header = (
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
      <h1 className="text-lg font-semibold">Settings</h1>
    </div>
  );

  if (loadStatus === 'loading') {
    return (
      <div className="w-[400px] p-4">
        {header}
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div className="w-[400px] p-4">
        {header}
        <div className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 break-all dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {loadError}
        </div>
      </div>
    );
  }

  return (
    <div className="w-[400px] p-4">
      {header}

      <div className="mb-4">
        <label
          htmlFor="terminal-input"
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          Terminal Application
        </label>
        <input
          id="terminal-input"
          type="text"
          className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
          placeholder={defaultTerminal}
          value={terminal}
          onChange={(e) => {
            setTerminal(e.target.value);
            clearSaveStatus();
          }}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Full path to the terminal app (e.g. /Applications/iTerm.app)
        </p>
      </div>

      <div className="mb-4">
        <h2 className="mb-2 text-sm font-semibold">Claude Code Options</h2>
        <ClaudeOptionsControls
          options={claudeOptions}
          onChange={(opts) => {
            setClaudeOptions(opts);
            clearSaveStatus();
          }}
        />
      </div>

      {saveStatus === 'saved' && (
        <div className="mb-3 rounded border border-green-200 bg-green-50 px-2 py-1.5 text-xs text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">
          {saveMessage}
        </div>
      )}

      {saveStatus === 'error' && (
        <div className="mb-3 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {saveMessage}
        </div>
      )}

      <Button
        className="w-full"
        onClick={handleSave}
        disabled={saveStatus === 'saving'}
      >
        {saveStatus === 'saving' ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}
