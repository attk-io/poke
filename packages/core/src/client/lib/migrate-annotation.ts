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

const FIELD_TO_FRONTMATTER_KEYS: Record<AnnotationFieldKey, string[]> = {
  source: ['source'],
  projectRoot: ['source'],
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

  const disabledFields: AnnotationFieldKey[] = [];

  for (const key of ALL_FIELD_KEYS) {
    if (key === 'projectRoot') {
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
