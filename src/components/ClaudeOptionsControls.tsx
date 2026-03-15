import { Switch } from '@/components/ui/switch';
import type { ClaudeOptions } from '@/lib/claude-options';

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
    <div className="space-y-3">
      {/* Model */}
      <div>
        <label
          htmlFor="model-select"
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          Model
        </label>
        <select
          id="model-select"
          className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
          value={options.model}
          onChange={(e) => update('model', e.target.value)}
        >
          <option value="">Default</option>
          <option value="opus">Opus</option>
          <option value="sonnet">Sonnet</option>
          <option value="haiku">Haiku</option>
        </select>
      </div>

      {/* Continue */}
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

      {/* Skip Permissions */}
      <div className="flex items-center justify-between">
        <label
          htmlFor="skip-perms-switch"
          className="text-xs font-medium text-amber-600 dark:text-amber-400"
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

      {/* Resume */}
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
            className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
            placeholder="Session ID"
            value={options.resume.sessionId}
            onChange={(e) =>
              update('resume', { ...options.resume, sessionId: e.target.value })
            }
          />
        )}
      </div>

      {/* Worktree */}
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
            className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
            placeholder="Worktree name (optional)"
            value={options.worktree.name}
            onChange={(e) =>
              update('worktree', { ...options.worktree, name: e.target.value })
            }
          />
        )}
      </div>

      {/* Additional Flags */}
      <div>
        <label
          htmlFor="flags-input"
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          Additional flags
        </label>
        <input
          id="flags-input"
          type="text"
          className="w-full rounded border border-input bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
          placeholder="e.g. --verbose --max-turns 10"
          value={options.claudeFlags}
          onChange={(e) => update('claudeFlags', e.target.value)}
        />
      </div>
    </div>
  );
}
