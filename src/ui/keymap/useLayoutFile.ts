// The layout file a save would write now, for showing a piece of it (Key
// details' RMK tab): rendered by the board's document tools, as Save renders
// it, and never written anywhere. A board without document tools has no file:
// null. While it renders: undefined.

import { useEffect, useState } from "react";
import { documentAdapterFor } from "../../config/adapters";
import { useWorkbench } from "../state";

export function useLayoutFile(): string | null | undefined {
  const { bundle, state } = useWorkbench();
  const tools = bundle.boardProfile?.documents;
  const adapter = tools?.formats.includes("toml") ? documentAdapterFor(tools) : undefined;
  const [text, setText] = useState<string | null | undefined>(adapter ? undefined : null);
  useEffect(() => {
    if (!adapter) return;
    let live = true;
    void (async () => {
      try {
        await adapter.initialize();
        const catalog = await adapter.loadCatalog(bundle.session, state, bundle.extensionEffectNames, bundle.extensionPaletteNames);
        const rendered = adapter.exportDocument(state, catalog, "toml", bundle.workspace?.sourceText ?? undefined, [], bundle.topology);
        if (live) setText(rendered);
      } catch {
        if (live) setText(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [adapter, bundle, state]);
  return text;
}
