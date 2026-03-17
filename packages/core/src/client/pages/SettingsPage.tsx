import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { ArrowLeft, Monitor, Sun, Moon, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Switch } from '../components/ui/switch';
import { ClaudeOptionsControls } from '../components/ClaudeOptionsControls';
import * as api from '../api';
import type {
  ClaudeOptions,
  ThemePreference,
  WidgetAnchor,
  PanelAnchor,
} from '../types';
import { debounce } from '../lib/debounce';

type SettingsPageProps = {
  onBack: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  alwaysOnTop: boolean;
  onAlwaysOnTopChange: (value: boolean) => void;
  widgetAnchor: WidgetAnchor;
  onWidgetAnchorChange: (value: WidgetAnchor) => void;
  panelAnchor: PanelAnchor;
  onPanelAnchorChange: (value: PanelAnchor) => void;
};

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2.5 mt-5 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground first:mt-0">
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" />
    </h2>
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

const WIDGET_ANCHOR_OPTIONS: { value: WidgetAnchor; label: string }[] = [
  { value: 'top left', label: 'Top Left' },
  { value: 'top', label: 'Top Center' },
  { value: 'top right', label: 'Top Right' },
  { value: 'bottom left', label: 'Bottom Left' },
  { value: 'bottom', label: 'Bottom Center' },
  { value: 'bottom right', label: 'Bottom Right' },
];

const PANEL_ANCHOR_OPTIONS: { value: PanelAnchor; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

type SaveIndicator = 'idle' | 'saving' | 'saved' | 'error';

export function SettingsPage({
  onBack,
  theme,
  onThemeChange,
  alwaysOnTop,
  onAlwaysOnTopChange,
  widgetAnchor,
  onWidgetAnchorChange,
  panelAnchor,
  onPanelAnchorChange,
}: SettingsPageProps) {
  const [terminal, setTerminal] = useState('');
  const [claudeOptions, setClaudeOptions] = useState<ClaudeOptions | null>(
    null,
  );

  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState('');
  const [saveIndicator, setSaveIndicator] = useState<SaveIndicator>('idle');

  const themeRef = useRef(theme);
  themeRef.current = theme;
  const terminalRef = useRef(terminal);
  terminalRef.current = terminal;
  const claudeOptionsRef = useRef(claudeOptions);
  claudeOptionsRef.current = claudeOptions;
  const alwaysOnTopRef = useRef(alwaysOnTop);
  alwaysOnTopRef.current = alwaysOnTop;
  const widgetAnchorRef = useRef(widgetAnchor);
  widgetAnchorRef.current = widgetAnchor;
  const panelAnchorRef = useRef(panelAnchor);
  panelAnchorRef.current = panelAnchor;
  const onAlwaysOnTopChangeRef = useRef(onAlwaysOnTopChange);
  onAlwaysOnTopChangeRef.current = onAlwaysOnTopChange;
  const onWidgetAnchorChangeRef = useRef(onWidgetAnchorChange);
  onWidgetAnchorChangeRef.current = onWidgetAnchorChange;
  const onPanelAnchorChangeRef = useRef(onPanelAnchorChange);
  onPanelAnchorChangeRef.current = onPanelAnchorChange;

  const persistSettings = useCallback(() => {
    setSaveIndicator('saving');
    api
      .saveSettings({
        terminal: terminalRef.current,
        claude: claudeOptionsRef.current,
        theme: themeRef.current,
        alwaysOnTop: alwaysOnTopRef.current,
        widgetAnchor: widgetAnchorRef.current,
        panelAnchor: panelAnchorRef.current,
      })
      .then((data) => {
        setSaveIndicator(data.ok ? 'saved' : 'error');
      })
      .catch(() => {
        setSaveIndicator('error');
      });
  }, []);

  const debouncedSave = useMemo(
    () => debounce(persistSettings, 1500),
    [persistSettings],
  );

  function triggerAutoSave() {
    setSaveIndicator('idle');
    debouncedSave();
  }

  function loadSettingsFromServer() {
    setLoadStatus('loading');
    api
      .getSettings()
      .then((data: unknown) => {
        const d = data as {
          settings?: {
            terminal: string;
            claude?: ClaudeOptions;
            theme?: ThemePreference;
            alwaysOnTop?: boolean;
            widgetAnchor?: WidgetAnchor;
            panelAnchor?: PanelAnchor;
          };
          ok?: false;
          error?: string;
        };
        if (d.ok === false) {
          setLoadStatus('error');
          setLoadError(d.error ?? 'Failed to load');
          return;
        }
        setTerminal(d.settings?.terminal ?? '');
        if (d.settings?.claude) {
          setClaudeOptions(d.settings.claude);
        }
        if (
          d.settings?.theme &&
          (d.settings.theme === 'light' ||
            d.settings.theme === 'dark' ||
            d.settings.theme === 'system')
        ) {
          onThemeChange(d.settings.theme);
        }
        if (typeof d.settings?.alwaysOnTop === 'boolean') {
          onAlwaysOnTopChangeRef.current(d.settings.alwaysOnTop);
        }
        if (d.settings?.widgetAnchor) {
          onWidgetAnchorChangeRef.current(d.settings.widgetAnchor);
        }
        if (d.settings?.panelAnchor) {
          onPanelAnchorChangeRef.current(d.settings.panelAnchor);
        }
        setLoadStatus('loaded');
        setSaveIndicator('idle');
      })
      .catch((err: unknown) => {
        setLoadStatus('error');
        setLoadError(String(err));
      });
  }

  useEffect(() => {
    loadSettingsFromServer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      <h1 className="font-display flex-1 text-xl text-foreground">Settings</h1>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 hover:text-primary"
        onClick={loadSettingsFromServer}
        title="Refresh settings from disk"
      >
        <RefreshCw className="size-3.5" />
      </Button>
      {saveIndicator !== 'idle' && (
        <span
          className={`text-[10px] font-medium ${
            saveIndicator === 'saving'
              ? 'text-muted-foreground'
              : saveIndicator === 'saved'
                ? 'text-primary'
                : 'text-destructive'
          }`}
        >
          {saveIndicator === 'saving'
            ? 'Saving...'
            : saveIndicator === 'saved'
              ? 'Saved'
              : 'Error'}
        </span>
      )}
    </div>
  );

  if (loadStatus === 'loading') {
    return (
      <div className="overflow-y-auto px-5 py-6">
        {header}
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div className="overflow-y-auto px-5 py-6">
        {header}
        <div className="mb-3 border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {loadError}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto px-5 py-6">
      {header}

      <SectionHeading>Appearance</SectionHeading>
      <div className="mb-5">
        <label className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Theme
        </label>
        <ThemeToggle
          value={theme}
          onChange={(newTheme) => {
            onThemeChange(newTheme);
            triggerAutoSave();
          }}
        />
      </div>

      <div className="mb-5 flex items-center justify-between">
        <div>
          <label className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Always on top
          </label>
          <p className="mt-0.5 text-xs text-muted-foreground/70">
            Keep the panel visible during element inspection
          </p>
        </div>
        <Switch
          size="sm"
          checked={alwaysOnTop}
          onCheckedChange={(checked) => {
            onAlwaysOnTopChange(checked);
            triggerAutoSave();
          }}
        />
      </div>

      <div className="mb-5">
        <label
          htmlFor="widget-anchor-select"
          className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          Widget position
        </label>
        <select
          id="widget-anchor-select"
          className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          value={widgetAnchor}
          onChange={(e) => {
            onWidgetAnchorChange(e.target.value as WidgetAnchor);
            triggerAutoSave();
          }}
        >
          {WIDGET_ANCHOR_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-muted-foreground/70">
          Screen position of the floating widget when the panel is closed
        </p>
      </div>

      <div className="mb-5">
        <label
          htmlFor="panel-anchor-select"
          className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          Panel side
        </label>
        <select
          id="panel-anchor-select"
          className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          value={panelAnchor}
          onChange={(e) => {
            onPanelAnchorChange(e.target.value as PanelAnchor);
            triggerAutoSave();
          }}
        >
          {PANEL_ANCHOR_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-muted-foreground/70">
          Which side of the screen the panel slides in from
        </p>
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
          placeholder="/Applications/Terminal.app"
          value={terminal}
          onChange={(e) => {
            setTerminal(e.target.value);
            triggerAutoSave();
          }}
        />
        <p className="mt-1.5 text-xs text-muted-foreground/70">
          Full path to the terminal app (e.g. /Applications/iTerm.app)
        </p>
      </div>

      <SectionHeading>Claude Code Options</SectionHeading>
      <div className="mb-5">
        {claudeOptions ? (
          <ClaudeOptionsControls
            options={claudeOptions}
            onChange={(opts) => {
              setClaudeOptions(opts);
              triggerAutoSave();
            }}
          />
        ) : (
          <p className="text-xs text-muted-foreground">Loading options...</p>
        )}
      </div>
    </div>
  );
}
