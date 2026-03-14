import type { CapturedElement } from '@/entrypoints/content';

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

export function serializeAnnotation(
  element: CapturedElement,
  filename: string,
  fields?: AnnotationFieldToggles,
): string {
  const createdAt = new Date().toISOString();

  const lines: string[] = [
    '---',
    `id: ${escapeYaml(filename)}`,
    `created_at: ${createdAt}`,
    `tag_name: ${element.tagName.toLowerCase()}`,
  ];

  if (element.id) {
    lines.push(`element_id: ${escapeYaml(element.id)}`);
  }

  if (element.classList.length > 0) {
    lines.push(`class_list:`);
    for (const cls of element.classList) {
      lines.push(`  - ${escapeYaml(cls)}`);
    }
  }

  if (!fields || fields.selector) {
    lines.push(`selector: ${escapeYaml(element.selector)}`);
  }

  if ((!fields || fields.source) && element.sourceLocation) {
    lines.push(`source:`);
    lines.push(`  file: ${escapeYaml(element.sourceLocation.fileName)}`);
    lines.push(`  line: ${element.sourceLocation.lineNumber}`);
    lines.push(
      `  component: ${escapeYaml(element.sourceLocation.componentName)}`,
    );
    if ((!fields || fields.projectRoot) && element.sourceLocation.projectRoot) {
      lines.push(
        `  project_root: ${escapeYaml(element.sourceLocation.projectRoot)}`,
      );
    }
  }

  if (
    (!fields || fields.attributes) &&
    Object.keys(element.attributes).length > 0
  ) {
    lines.push(`attributes:`);
    for (const [key, value] of Object.entries(element.attributes)) {
      lines.push(`  ${key}: ${escapeYaml(value)}`);
    }
  }

  if ((!fields || fields.textContent) && element.textContent) {
    lines.push(`text_content: ${escapeYaml(element.textContent)}`);
  }

  if (!fields || fields.boundingRect) {
    lines.push(
      `rect: { x: ${element.rect.x}, y: ${element.rect.y}, width: ${element.rect.width}, height: ${element.rect.height} }`,
    );
  }

  if ((!fields || fields.ancestors) && element.ancestors.length > 0) {
    lines.push(`ancestors:`);
    for (const a of element.ancestors) {
      const tag = a.tagName.toLowerCase();
      const classes = a.classList.length > 0 ? `.${a.classList.join('.')}` : '';
      lines.push(`  - ${tag}${classes}`);
    }
  }

  if (!fields || fields.siblings) {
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
  }

  if (!fields || fields.outerHTML) {
    lines.push(`outer_html: ${escapeYaml(element.outerHTML)}`);
  }
  lines.push('---');
  lines.push('');
  lines.push('<!-- Developer Notes -->');
  lines.push('');

  return lines.join('\n');
}
