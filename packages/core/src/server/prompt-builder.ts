function toStr(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return '';
}

export function buildPromptFromAnnotation(
  frontmatter: Record<string, unknown>,
  body: string,
  annotationFilePath: string,
): string {
  const disabled = Array.isArray(frontmatter.disabled_fields)
    ? frontmatter.disabled_fields.filter(
        (v): v is string => typeof v === 'string',
      )
    : [];
  const isEnabled = (field: string) => !disabled.includes(field);

  const source =
    typeof frontmatter.source === 'object' && frontmatter.source !== null
      ? (frontmatter.source as Record<string, unknown>)
      : {};
  const lines: string[] = [
    'The following is a dev annotation captured from the app.',
    '',
  ];

  const fmType = toStr(frontmatter.type);
  const srcFile = toStr(source.file);
  const srcLine = toStr(source.line);
  const srcComponent = toStr(source.component);
  const tagName = toStr(frontmatter.tag_name);
  const selector = toStr(frontmatter.selector);

  if (fmType) lines.push(`- Type: ${fmType}`);
  if (srcFile)
    lines.push(`- Source: ${srcFile}${srcLine ? ':' + srcLine : ''}`);
  if (srcComponent) lines.push(`- Component: ${srcComponent}`);
  if (tagName) lines.push(`- Element: <${tagName}>`);
  if (selector) lines.push(`- Selector: ${selector}`);

  if (isEnabled('ancestors') && Array.isArray(frontmatter.ancestors)) {
    lines.push(
      `- Ancestors: ${frontmatter.ancestors.map((v) => toStr(v)).join(' > ')}`,
    );
  }
  if (isEnabled('siblings')) {
    const parts: string[] = [];
    const prevSibling = toStr(frontmatter.previous_sibling);
    const nextSibling = toStr(frontmatter.next_sibling);
    if (prevSibling) parts.push(`prev=${prevSibling}`);
    if (nextSibling) parts.push(`next=${nextSibling}`);
    if (parts.length) lines.push(`- Siblings: ${parts.join(', ')}`);
  }
  if (isEnabled('attributes') && frontmatter.attributes) {
    const attrs =
      typeof frontmatter.attributes === 'object' &&
      frontmatter.attributes !== null
        ? (frontmatter.attributes as Record<string, unknown>)
        : {};
    const pairs = Object.entries(attrs)
      .map(([k, v]) => `${k}=${toStr(v)}`)
      .join(', ');
    if (pairs) lines.push(`- Attributes: ${pairs}`);
  }
  const textContent = toStr(frontmatter.text_content);
  if (isEnabled('textContent') && textContent) {
    lines.push(`- Text Content: ${textContent}`);
  }
  const outerHtml = toStr(frontmatter.outer_html);
  if (isEnabled('outerHTML') && outerHtml) {
    lines.push(`- outerHTML: ${outerHtml}`);
  }

  const prompt = body.replace(/<!--\s*Developer Notes\s*-->/g, '').trim();
  if (prompt) {
    lines.push('', "The user's request:", prompt);
  }

  lines.push(
    '',
    'When you have completed this task, update the annotation file at',
    annotationFilePath,
    'by changing `status: open` to `status: complete` in the frontmatter.',
  );

  return lines.join('\n');
}
