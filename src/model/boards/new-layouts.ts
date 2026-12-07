// What a new layout is on each board that offers one: a layout file, opened as
// that file opens from Open (ADR 0067). The files sit beside this module,
// bundled into the build as text. Data only, on each board's profile.

import GLOVE80_NEW_LAYOUT from "./new-layouts/glove80.toml?raw";
import GO60_NEW_LAYOUT from "./new-layouts/go60.toml?raw";

export { GLOVE80_NEW_LAYOUT, GO60_NEW_LAYOUT };
