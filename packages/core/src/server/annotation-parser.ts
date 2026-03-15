export function parseFrontmatter(content: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  const lines = content.split('\n');
  if (lines[0]?.trim() !== '---') {
    return { frontmatter: {}, body: content };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === '---') {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) {
    return { frontmatter: {}, body: content };
  }

  const frontmatter: Record<string, unknown> = {};
  let currentKey: string | null = null;
  let currentList: string[] | null = null;
  let currentNested: Record<string, unknown> | null = null;
  let nestedKey: string | null = null;

  for (let i = 1; i < endIndex; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;

    // List item (indented with "- ")
    if (/^\s+- /.test(line) && currentList !== null) {
      const value = trimmed.slice(2).trim();
      currentList.push(unquoteYaml(value));
      continue;
    }

    // Nested key: value (indented)
    if (/^\s+\S/.test(line) && currentNested !== null && nestedKey !== null) {
      const nestedMatch = trimmed.match(/^([\w][\w.-]*):\s*(.*)$/);
      if (nestedMatch) {
        const nKey = nestedMatch[1];
        const nVal = nestedMatch[2];
        if (nKey !== undefined && nVal !== undefined) {
          currentNested[nKey] = unquoteYaml(nVal);
        }
        continue;
      }
    }

    // Flush any pending list or nested object
    if (currentList !== null && currentKey !== null) {
      frontmatter[currentKey] = currentList;
      currentList = null;
      currentKey = null;
    }
    if (currentNested !== null && nestedKey !== null) {
      frontmatter[nestedKey] = currentNested;
      currentNested = null;
      nestedKey = null;
    }

    // Top-level key: value
    const match = trimmed.match(/^(\w+):\s*(.*)$/);
    if (match) {
      const key = match[1];
      const value = match[2];
      if (key === undefined || value === undefined) continue;
      if (value === '') {
        // Could be a nested object or list — peek ahead
        const nextLine = i + 1 < endIndex ? lines[i + 1] : '';
        if (nextLine && /^\s+- /.test(nextLine)) {
          currentKey = key;
          currentList = [];
        } else if (nextLine && /^\s+[\w][\w.-]*:/.test(nextLine)) {
          nestedKey = key;
          currentNested = {};
        } else {
          frontmatter[key] = '';
        }
      } else {
        frontmatter[key] = unquoteYaml(value);
      }
    }
  }

  // Flush remaining
  if (currentList !== null && currentKey !== null) {
    frontmatter[currentKey] = currentList;
  }
  if (currentNested !== null && nestedKey !== null) {
    frontmatter[nestedKey] = currentNested;
  }

  const body = lines
    .slice(endIndex + 1)
    .join('\n')
    .trim();
  return { frontmatter, body };
}

function unquoteYaml(value: string): string {
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    try {
      const parsed: unknown = JSON.parse(
        value.startsWith("'") ? `"${value.slice(1, -1)}"` : value,
      );
      return typeof parsed === 'string' ? parsed : value.slice(1, -1);
    } catch {
      return value.slice(1, -1);
    }
  }
  return value;
}
