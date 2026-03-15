export type ClaudeOptions = {
  model: string;
  continue: boolean;
  dangerouslySkipPermissions: boolean;
  resume: { enabled: boolean; sessionId: string };
  worktree: { enabled: boolean; name: string };
  claudeFlags: string;
};

export const CLAUDE_DEFAULTS: ClaudeOptions = {
  model: '',
  continue: false,
  dangerouslySkipPermissions: false,
  resume: { enabled: false, sessionId: '' },
  worktree: { enabled: false, name: '' },
  claudeFlags: '',
};
