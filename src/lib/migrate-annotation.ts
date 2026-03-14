import {
  ANNOTATION_VERSION,
  ALL_FIELD_KEYS,
  type AnnotationFieldKey,
  type AnnotationFieldToggles,
} from './serialize-annotation';

export type RawAnnotation = {
  id: string;
  frontmatter: Record<string, unknown>;
  body: string;
};

/**
 * Maps toggle field keys to the frontmatter keys that indicate the field has data.
 * Used during v1→v2 migration to determine which fields were present (enabled)
 * vs absent (disabled) in the original save.
 */
const FIELD_TO_FRONTMATTER_KEYS: Record<AnnotationFieldKey, string[]> = {
  source: ['source'],
  projectRoot: ['source'], // nested under source.project_root, checked separately
  selector: ['selector'],
  ancestors: ['ancestors'],
  siblings: ['previous_sibling', 'next_sibling'],
  attributes: ['attributes'],
  textContent: ['text_content'],
  boundingRect: ['rect'],
  outerHTML: ['outer_html'],
};

function migrateV1ToV2(raw: RawAnnotation): RawAnnotation {
  const fm = { ...raw.frontmatter };

  // Determine which fields are disabled (absent from frontmatter)
  const disabledFields: AnnotationFieldKey[] = [];

  for (const key of ALL_FIELD_KEYS) {
    if (key === 'projectRoot') {
      // Special case: projectRoot is nested under source.project_root
      const source = fm.source as Record<string, unknown> | undefined;
      if (!source || !source.project_root) {
        disabledFields.push(key);
      }
      continue;
    }

    const fmKeys = FIELD_TO_FRONTMATTER_KEYS[key];
    const hasAny = fmKeys.some((fmKey) => fm[fmKey] != null);
    if (!hasAny) {
      disabledFields.push(key);
    }
  }

  fm.version = ANNOTATION_VERSION;
  if (disabledFields.length > 0) {
    fm.disabled_fields = disabledFields;
  }

  return { ...raw, frontmatter: fm };
}

/**
 * Migrates an annotation to the latest version.
 * Returns the annotation unchanged if already at the latest version.
 */
export function migrateAnnotation(raw: RawAnnotation): RawAnnotation {
  const version = (raw.frontmatter.version as number) ?? 1;

  if (version >= ANNOTATION_VERSION) {
    return raw;
  }

  let migrated = raw;
  if (version < 2) {
    migrated = migrateV1ToV2(migrated);
  }

  return migrated;
}

/**
 * Extracts AnnotationFieldToggles from a v2 annotation's frontmatter.
 */
export function getTogglesFromFrontmatter(
  frontmatter: Record<string, unknown>,
): AnnotationFieldToggles {
  const disabled = (frontmatter.disabled_fields as string[]) ?? [];
  const toggles: AnnotationFieldToggles = {
    source: true,
    projectRoot: true,
    selector: true,
    ancestors: true,
    siblings: true,
    attributes: true,
    textContent: true,
    boundingRect: true,
    outerHTML: true,
  };

  for (const key of disabled) {
    if (key in toggles) {
      toggles[key as AnnotationFieldKey] = false;
    }
  }

  return toggles;
}
