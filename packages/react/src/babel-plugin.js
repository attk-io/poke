/**
 * Dev-only Babel plugin: adds data-source="relative/path.tsx:line" to host JSX elements
 * so the dev inspector can map DOM nodes back to source code.
 *
 * @param {{ types: import('@babel/types') }} babel
 * @param {{ projectRoot?: string }} opts
 */
export default function devSourceAttributePlugin({ types: t }, opts = {}) {
  // eslint-disable-next-line no-undef
  const projectRoot = opts.projectRoot || process.cwd();

  return {
    visitor: {
      JSXOpeningElement(nodePath, state) {
        const name = nodePath.node.name;
        // Only add to host elements (lowercase tag names like div, span, etc.)
        if (!t.isJSXIdentifier(name) || !/^[a-z]/.test(name.name)) return;

        // Skip if element already has a data-source attribute
        const hasDataSource = nodePath.node.attributes.some(
          (attr) =>
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name, { name: 'data-source' }),
        );
        if (hasDataSource) return;

        const loc = nodePath.node.loc;
        if (!loc) return;

        const fileName = (state.filename ?? '').replace(projectRoot + '/', '');
        const line = loc.start.line;

        nodePath.node.attributes.push(
          t.jsxAttribute(
            t.jsxIdentifier('data-source'),
            t.stringLiteral(`${fileName}:${line}`),
          ),
        );
      },
    },
  };
}
