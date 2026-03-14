import type { CapturedElement } from '@/entrypoints/content';

export const ANNOTATION_VERSION = 2;

function escapeYaml(value: string): string {
  if (
    value.includes(':') ||
    value.includes('#') ||
    value.includes('\n') ||
    value.includes('"') ||
    value.includes("'") ||
    value.startsWith(' ') ||
    value.endsWith(' ')
  ) {
    return JSON.stringify(value);
  }
  return value;
}

export type AnnotationStatus = 'open' | 'complete' | 'canceled';
export type AnnotationType = 'bug' | 'enhancement';

export interface AnnotationMeta {
  status: AnnotationStatus;
  type: AnnotationType;
  prompt: string;
}

export const DEFAULT_ANNOTATION_META: AnnotationMeta = {
  status: 'open',
  type: 'bug',
  prompt: '',
};

export interface AnnotationFieldToggles {
  source: boolean;
  projectRoot: boolean;
  selector: boolean;
  ancestors: boolean;
  siblings: boolean;
  attributes: boolean;
  textContent: boolean;
  boundingRect: boolean;
  outerHTML: boolean;
}

export const DEFAULT_FIELD_TOGGLES: AnnotationFieldToggles = {
  source: true,
  projectRoot: true,
  selector: true,
  ancestors: false,
  siblings: false,
  attributes: false,
  textContent: false,
  boundingRect: false,
  outerHTML: false,
};

export type AnnotationFieldKey = keyof AnnotationFieldToggles;

export const ALL_FIELD_KEYS: AnnotationFieldKey[] = [
  'source',
  'projectRoot',
  'selector',
  'ancestors',
  'siblings',
  'attributes',
  'textContent',
  'boundingRect',
  'outerHTML',
];

export function serializeAnnotation(
  element: CapturedElement,
  filename: string,
  fields: AnnotationFieldToggles,
  createdAt?: string,
  meta?: AnnotationMeta,
): string {
  const timestamp = createdAt ?? new Date().toISOString();

  const disabledFields = ALL_FIELD_KEYS.filter((key) => !fields[key]);

  const lines: string[] = [
    '---',
    `version: ${ANNOTATION_VERSION}`,
    `id: ${escapeYaml(filename)}`,
    `created_at: ${timestamp}`,
    `status: ${meta?.status ?? DEFAULT_ANNOTATION_META.status}`,
    `type: ${meta?.type ?? DEFAULT_ANNOTATION_META.type}`,
    `tag_name: ${element.tagName.toLowerCase()}`,
  ];

  if (meta?.prompt) {
    lines.push(`prompt: ${escapeYaml(meta.prompt)}`);
  }

  if (disabledFields.length > 0) {
    lines.push(`disabled_fields:`);
    for (const field of disabledFields) {
      lines.push(`  - ${field}`);
    }
  }

  if (element.id) {
    lines.push(`element_id: ${escapeYaml(element.id)}`);
  }

  if (element.classList.length > 0) {
    lines.push(`class_list:`);
    for (const cls of element.classList) {
      lines.push(`  - ${escapeYaml(cls)}`);
    }
  }

  lines.push(`selector: ${escapeYaml(element.selector)}`);

  if (element.sourceLocation) {
    lines.push(`source:`);
    lines.push(`  file: ${escapeYaml(element.sourceLocation.fileName)}`);
    lines.push(`  line: ${element.sourceLocation.lineNumber}`);
    lines.push(
      `  component: ${escapeYaml(element.sourceLocation.componentName)}`,
    );
    if (element.sourceLocation.projectRoot) {
      lines.push(
        `  project_root: ${escapeYaml(element.sourceLocation.projectRoot)}`,
      );
    }
  }

  if (Object.keys(element.attributes).length > 0) {
    lines.push(`attributes:`);
    for (const [key, value] of Object.entries(element.attributes)) {
      lines.push(`  ${key}: ${escapeYaml(value)}`);
    }
  }

  if (element.textContent) {
    lines.push(`text_content: ${escapeYaml(element.textContent)}`);
  }

  lines.push(
    `rect: { x: ${element.rect.x}, y: ${element.rect.y}, width: ${element.rect.width}, height: ${element.rect.height} }`,
  );

  if (element.ancestors.length > 0) {
    lines.push(`ancestors:`);
    for (const a of element.ancestors) {
      const tag = a.tagName.toLowerCase();
      const classes = a.classList.length > 0 ? `.${a.classList.join('.')}` : '';
      lines.push(`  - ${tag}${classes}`);
    }
  }

  if (element.previousSibling) {
    const tag = element.previousSibling.tagName.toLowerCase();
    const classes =
      element.previousSibling.classList.length > 0
        ? `.${element.previousSibling.classList.join('.')}`
        : '';
    lines.push(`previous_sibling: ${tag}${classes}`);
  }

  if (element.nextSibling) {
    const tag = element.nextSibling.tagName.toLowerCase();
    const classes =
      element.nextSibling.classList.length > 0
        ? `.${element.nextSibling.classList.join('.')}`
        : '';
    lines.push(`next_sibling: ${tag}${classes}`);
  }

  lines.push(`outer_html: ${escapeYaml(element.outerHTML)}`);

  lines.push('---');
  lines.push('');
  lines.push('<!-- Developer Notes -->');
  lines.push('');

  return lines.join('\n');
}
