type BabelAPI = { types: typeof import('@babel/types') };
type PluginOptions = { projectRoot?: string };

declare function devSourceAttributePlugin(
  babel: BabelAPI,
  opts?: PluginOptions,
): { visitor: Record<string, unknown> };

export default devSourceAttributePlugin;
