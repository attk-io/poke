import { Switch } from './ui/switch';
import type { ClaudeOptions } from '../types';

type ClaudeOptionsControlsProps = {
  options: ClaudeOptions;
  onChange: (options: ClaudeOptions) => void;
};

export function ClaudeOptionsControls({
  options,
  onChange,
}: ClaudeOptionsControlsProps) {
  function update<K extends keyof ClaudeOptions>(
    key: K,
    value: ClaudeOptions[K],
  ) {
    onChange({ ...options, [key]: value });
  }

  return (
    <div className="space-y-3.5">
      <div>
        <label
          htmlFor="model-select"
          className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          Model
        </label>
        <select
          id="model-select"
          className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          value={options.model}
          onChange={(e) => update('model', e.target.value)}
        >
          <option value="">Default</option>
          <option value="opus">Opus</option>
          <option value="sonnet">Sonnet</option>
          <option value="haiku">Haiku</option>
        </select>
      </div>

      <div className="flex items-center justify-between">
        <label
          htmlFor="continue-switch"
          className="text-xs font-medium text-muted-foreground"
        >
          Continue last conversation
        </label>
        <Switch
          id="continue-switch"
          size="sm"
          checked={options.continue}
          onCheckedChange={(checked: boolean) => update('continue', checked)}
        />
      </div>

      <div className="flex items-center justify-between">
        <label
          htmlFor="skip-perms-switch"
          className="text-xs font-medium text-primary"
        >
          Skip permissions
        </label>
        <Switch
          id="skip-perms-switch"
          size="sm"
          checked={options.dangerouslySkipPermissions}
          onCheckedChange={(checked: boolean) =>
            update('dangerouslySkipPermissions', checked)
          }
        />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="resume-switch"
            className="text-xs font-medium text-muted-foreground"
          >
            Resume session
          </label>
          <Switch
            id="resume-switch"
            size="sm"
            checked={options.resume.enabled}
            onCheckedChange={(checked: boolean) =>
              update('resume', { ...options.resume, enabled: checked })
            }
          />
        </div>
        {options.resume.enabled && (
          <input
            type="text"
            className="mt-1.5 w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
            placeholder="Session ID"
            value={options.resume.sessionId}
            onChange={(e) =>
              update('resume', { ...options.resume, sessionId: e.target.value })
            }
          />
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="worktree-switch"
            className="text-xs font-medium text-muted-foreground"
          >
            Worktree
          </label>
          <Switch
            id="worktree-switch"
            size="sm"
            checked={options.worktree.enabled}
            onCheckedChange={(checked: boolean) =>
              update('worktree', { ...options.worktree, enabled: checked })
            }
          />
        </div>
        {options.worktree.enabled && (
          <input
            type="text"
            className="mt-1.5 w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
            placeholder="Worktree name (optional)"
            value={options.worktree.name}
            onChange={(e) =>
              update('worktree', { ...options.worktree, name: e.target.value })
            }
          />
        )}
      </div>

      <div>
        <label
          htmlFor="flags-input"
          className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          Additional flags
        </label>
        <input
          id="flags-input"
          type="text"
          className="w-full rounded border border-input bg-background px-2.5 py-1.5 text-sm text-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          placeholder="e.g. --verbose --max-turns 10"
          value={options.claudeFlags}
          onChange={(e) => update('claudeFlags', e.target.value)}
        />
      </div>
    </div>
  );
}
