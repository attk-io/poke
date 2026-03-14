/**
 * Generates a unique CSS selector for the given element.
 *
 * Priority (shortest unique wins):
 * 1. #id
 * 2. [data-testid="…"]
 * 3. Semantic attributes: data-test, data-cy, name, aria-label, role+type, href
 * 4. tag.class or tag.class1.class2
 * 5. Ancestor path with > and :nth-of-type(n) — max 6 levels
 */
export function buildUniqueSelector(el: Element): string {
  // 1. ID
  if (el.id) {
    const candidate = `#${CSS.escape(el.id)}`;
    if (isUnique(candidate)) return candidate;
  }

  // 2. data-testid
  const testId = el.getAttribute('data-testid');
  if (testId) {
    const candidate = `[data-testid="${CSS.escape(testId)}"]`;
    if (isUnique(candidate)) return candidate;
  }

  // 3. Other semantic attributes
  const semanticAttrs = ['data-test', 'data-cy', 'name', 'aria-label'] as const;
  for (const attr of semanticAttrs) {
    const value = el.getAttribute(attr);
    if (value) {
      const candidate = `[${attr}="${CSS.escape(value)}"]`;
      if (isUnique(candidate)) return candidate;
    }
  }

  // role + type combo
  const role = el.getAttribute('role');
  const type = el.getAttribute('type');
  if (role && type) {
    const candidate = `[role="${CSS.escape(role)}"][type="${CSS.escape(type)}"]`;
    if (isUnique(candidate)) return candidate;
  } else if (role) {
    const candidate = `[role="${CSS.escape(role)}"]`;
    if (isUnique(candidate)) return candidate;
  }

  // href (for links)
  const href = el.getAttribute('href');
  if (href) {
    const tag = el.tagName.toLowerCase();
    const candidate = `${tag}[href="${CSS.escape(href)}"]`;
    if (isUnique(candidate)) return candidate;
  }

  // 4. tag.class combos
  const tag = el.tagName.toLowerCase();
  const classes = Array.from(el.classList).map((c) => `.${CSS.escape(c)}`);

  // Single class
  for (const cls of classes) {
    const candidate = `${tag}${cls}`;
    if (isUnique(candidate)) return candidate;
  }

  // Pair of classes
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      const candidate = `${tag}${classes[i]}${classes[j]}`;
      if (isUnique(candidate)) return candidate;
    }
  }

  // All classes
  if (classes.length > 2) {
    const candidate = `${tag}${classes.join('')}`;
    if (isUnique(candidate)) return candidate;
  }

  // 5. Ancestor path with :nth-of-type — walk up max 6 levels
  return buildAncestorPath(el);
}

function isUnique(selector: string): boolean {
  try {
    return document.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

function buildAncestorPath(el: Element): string {
  const parts: string[] = [];
  let current: Element | null = el;
  let depth = 0;

  while (current && depth < 6) {
    const tag = current.tagName.toLowerCase();
    let part = tag;

    // Add id if present
    if (current.id) {
      part = `#${CSS.escape(current.id)}`;
      parts.unshift(part);
      // An id anchor is sufficient — no need to go higher
      const candidate = parts.join(' > ');
      if (isUnique(candidate)) return candidate;
      // Even if not unique, the id is a good anchor so stop climbing
      break;
    }

    // Add :nth-of-type for disambiguation
    const parent: Element | null = current.parentElement;
    if (parent) {
      const siblings: Element[] = Array.from(parent.children).filter(
        (c: Element) => c.tagName === current!.tagName,
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        part = `${tag}:nth-of-type(${index})`;
      }
    }

    parts.unshift(part);

    const candidate = parts.join(' > ');
    if (isUnique(candidate)) return candidate;

    current = parent ?? null;
    depth++;
  }

  // Return whatever we built — best effort
  return parts.join(' > ');
}
