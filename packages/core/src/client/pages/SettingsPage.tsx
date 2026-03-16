import { useEffect, useState } from 'react';
import { ArrowLeft, Monitor, Sun, Moon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ClaudeOptionsControls } from '../components/ClaudeOptionsControls';
import * as api from '../api';
import type { ClaudeOptions, ThemePreference } from '../types';
import { CLAUDE_DEFAULTS } from '../types';

type SettingsPageProps = {
  onBack: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
};

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2.5 mt-5 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground first:mt-0">
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" />
    </h2>
  );
}

function StatusMessage({
  variant,
  children,
}: {
  variant: 'success' | 'error';
  children: React.ReactNode;
}) {
  return (
    <div
      className={`mb-3 border-l-2 px-3 py-2 text-xs ${
        variant === 'success'
          ? 'border-primary bg-brand-light/40 text-brand-muted dark:border-primary dark:bg-primary/10 dark:text-primary'
          : 'border-destructive bg-destructive/5 text-destructive'
      }`}
    >
      {children}
    </div>
  );
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

function ThemeToggle({
  value,
  onChange,
}: {
  value: ThemePreference;
  onChange: (theme: ThemePreference) => void;
}) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-md border border-input bg-muted p-0.5">
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="size-3.5" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsPage({
  onBack,
  theme,
  onThemeChange,
}: SettingsPageProps) {
  const [terminal, setTerminal] = useState('');
  const [defaultTerminal, setDefaultTerminal] = useState('');
  const [claudeOptions, setClaudeOptions] = useState<ClaudeOptions>({
    ...CLAUDE_DEFAULTS,
  });

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState('');
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    api
      .getSettings()
      .then((data: unknown) => {
        const d = data as {
          settings?: {
            terminal: string;
            claude?: ClaudeOptions;
            theme?: ThemePreference;
          };
          defaults?: { terminal: string };
          ok?: false;
          error?: string;
        };
        if (d.ok === false) {
          setLoadStatus('error');
          setLoadError(d.error ?? 'Failed to load');
          return;
        }
        setTerminal(d.settings?.terminal ?? '');
        setDefaultTerminal(d.defaults?.terminal ?? '');
        if (d.settings?.claude) {
          setClaudeOptions({ ...CLAUDE_DEFAULTS, ...d.settings.claude });
        }
        setLoadStatus('loaded');
      })
      .catch((err: unknown) => {
        setLoadStatus('error');
        setLoadError(String(err));
      });
  }, []);

  function clearSaveStatus() {
    if (saveStatus === 'saved' || saveStatus === 'error') {
      setSaveStatus('idle');
      setSaveMessage('');
    }
  }

  function handleThemeChange(newTheme: ThemePreference) {
    onThemeChange(newTheme);
    clearSaveStatus();
  }

  function handleSave() {
    setSaveStatus('saving');
    setSaveMessage('');

    api
      .saveSettings({ terminal, claude: claudeOptions, theme })
      .then((data) => {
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
    <div className="mb-5 flex items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        className="size-7 hover:text-primary"
        onClick={onBack}
        title="Back"
      >
        <ArrowLeft className="size-4" />
      </Button>
      <h1 className="font-display text-xl text-foreground">Settings</h1>
    </div>
  );

  if (loadStatus === 'loading') {
    return (
      <div className="px-5 py-6">
        {header}
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div className="px-5 py-6">
        {header}
        <StatusMessage variant="error">{loadError}</StatusMessage>
      </div>
    );
  }

  return (
    <div className="px-5 py-6">
      {header}

      <SectionHeading>Appearance</SectionHeading>
      <div className="mb-5">
        <label className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Theme
        </label>
        <ThemeToggle value={theme} onChange={handleThemeChange} />
      </div>

      <SectionHeading>Terminal</SectionHeading>
      <div className="mb-5">
        <label
          htmlFor="terminal-input"
          className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          Application Path
        </label>
        <input
          id="terminal-input"
          type="text"
          className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          placeholder={defaultTerminal}
          value={terminal}
          onChange={(e) => {
            setTerminal(e.target.value);
            clearSaveStatus();
          }}
        />
        <p className="mt-1.5 text-xs text-muted-foreground/70">
          Full path to the terminal app (e.g. /Applications/iTerm.app)
        </p>
      </div>

      <SectionHeading>Claude Code Options</SectionHeading>
      <div className="mb-5">
        <ClaudeOptionsControls
          options={claudeOptions}
          onChange={(opts) => {
            setClaudeOptions(opts);
            clearSaveStatus();
          }}
        />
      </div>

      {saveStatus === 'saved' && (
        <StatusMessage variant="success">{saveMessage}</StatusMessage>
      )}
      {saveStatus === 'error' && (
        <StatusMessage variant="error">{saveMessage}</StatusMessage>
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
