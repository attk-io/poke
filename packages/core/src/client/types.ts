export type CapturedElement = {
  tagName: string;
  id: string;
  className: string;
  classList: string[];
  attributes: Record<string, string>;
  textContent: string;
  outerHTML: string;
  rect: { x: number; y: number; width: number; height: number };
  ancestors: { tagName: string; classList: string[] }[];
  previousSibling: { tagName: string; classList: string[] } | null;
  nextSibling: { tagName: string; classList: string[] } | null;
  selector: string;
  sourceLocation?: SourceLocation;
};

export type SourceLocation = {
  fileName: string;
  lineNumber: number;
  componentName: string;
  projectRoot: string | null;
};

export type PageState =
  | { page: 'start' }
  | { page: 'detail'; element?: CapturedElement; annotationId?: string }
  | { page: 'index' }
  | { page: 'send-confirm'; annotationId: string }
  | { page: 'settings' };

export type AnnotationSummary = {
  id: string;
  tagName: string;
  selector: string;
  sourceFile?: string;
  sourceLine?: number;
  componentName?: string;
  createdAt: string;
  status?: string;
  type?: string;
};

export type AnnotationDetail = AnnotationSummary & {
  body: string;
  frontmatter: Record<string, unknown>;
};

export type PageConfig = {
  apiUrl: string;
  projectRoot: string;
};

export type NavState = {
  current: PageState;
  history: PageState[];
};

export type NavAction =
  | { type: 'navigate'; to: PageState }
  | { type: 'go_back' }
  | { type: 'restore'; current: PageState; history: PageState[] };

export type ClaudeOptions = {
  model: string;
  continue: boolean;
  dangerouslySkipPermissions: boolean;
  resume: { enabled: boolean; sessionId: string };
  worktree: { enabled: boolean; name: string };
  claudeFlags: string;
};

export type ThemePreference = 'system' | 'light' | 'dark';

export const CLAUDE_DEFAULTS: ClaudeOptions = {
  model: '',
  continue: false,
  dangerouslySkipPermissions: false,
  resume: { enabled: false, sessionId: '' },
  worktree: { enabled: false, name: '' },
  claudeFlags: '',
};
