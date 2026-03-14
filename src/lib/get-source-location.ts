export type SourceLocation = {
  fileName: string;
  lineNumber: number;
  componentName: string;
  projectRoot: string | null;
};

type ReactFiber = {
  elementType?: { displayName?: string; name?: string };
  type?: { displayName?: string; name?: string } | string;
  tag?: number;
  return: ReactFiber | null;
};

function getFiberFromElement(element: Element): ReactFiber | null {
  const keys = Object.keys(element);
  const fiberKey = keys.find((key) => key.startsWith('__reactFiber$'));
  if (!fiberKey) return null;
  return (element as unknown as Record<string, ReactFiber>)[fiberKey];
}

function getComponentName(fiber: ReactFiber): string {
  const type = fiber.elementType ?? fiber.type;
  if (typeof type === 'function' || typeof type === 'object') {
    const named = type as { displayName?: string; name?: string };
    return named.displayName ?? named.name ?? 'Unknown';
  }
  return 'Unknown';
}

function isFunctionComponent(fiber: ReactFiber): boolean {
  return fiber.tag === 0 || fiber.tag === 11 || fiber.tag === 15;
}

function findComponentName(element: Element): string {
  let fiber = getFiberFromElement(element);
  while (fiber) {
    if (isFunctionComponent(fiber)) {
      const name = getComponentName(fiber);
      if (name !== 'Unknown') return name;
    }
    fiber = fiber.return;
  }
  return 'Unknown';
}

function parseDataSource(
  value: string,
): { fileName: string; lineNumber: number } | null {
  const lastColon = value.lastIndexOf(':');
  if (lastColon <= 0) return null;
  const fileName = value.slice(0, lastColon);
  const lineNumber = parseInt(value.slice(lastColon + 1), 10);
  if (isNaN(lineNumber)) return null;
  return { fileName, lineNumber };
}

function getProjectRoot(): string | null {
  const meta = document.querySelector('meta[name="devinspector:project-root"]');
  return meta?.getAttribute('content') ?? null;
}

/**
 * Walk up the DOM tree to find the nearest element with a data-source attribute
 * (injected by the devSourceAttributePlugin Babel plugin).
 */
export function getSourceLocation(element: Element): SourceLocation | null {
  let el: Element | null = element;
  while (el) {
    const sourceAttr = el.getAttribute('data-source');
    if (sourceAttr) {
      const parsed = parseDataSource(sourceAttr);
      if (parsed) {
        return {
          fileName: parsed.fileName,
          lineNumber: parsed.lineNumber,
          componentName: findComponentName(el),
          projectRoot: getProjectRoot(),
        };
      }
    }
    el = el.parentElement;
  }

  return null;
}
