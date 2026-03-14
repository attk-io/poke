import type { CapturedElement } from '../content';

export type PageState =
  | { page: 'start' }
  | { page: 'detail'; element?: CapturedElement; annotationId?: string }
  | { page: 'index' }
  | { page: 'send-confirm'; annotationId: string };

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
  apiUrl: string | null;
  projectRoot: string | null;
};
