// ZMK's other names for a key in MoErgo JSON. ZMK's keys.h gives many keys
// more than one name (PERIOD is DOT, NUM_1 is N1, LPRN is LPAR, C_PLAY_PAUSE is
// C_PP, LEFT_WIN is LGUI); MoErgo's editor and GLIDE take any of them. The
// converter reads one or two per key and refuses the whole file for the rest
// ("unknown keycode 'PERIOD'"). Read here before it: each such name becomes a
// name the converter reads as the same key, so nothing is approximated and
// there is no note.
//
// The table holds every name in ZMK's keys.h that the converter refuses and
// whose HID usage (modifiers, page and id) the converter gives, under another
// name, exactly as keys.h defines it (ADR 0066 says how it was checked). Names
// the converter reads as another usage are never a target, so a refused name
// stays refused rather than open as a different key: K_VOL_UP is the keyboard
// page's volume key, and VOLU, its other name, reads as the consumer page's.
// Pure.

/** A ZMK name the converter refuses, and the name of the same key it reads. */
export const ZMK_KEY_ALIASES: Readonly<Record<string, string>> = {
  ATSN: "AT",
  BKSP: "BSPC",
  CLCK: "CAPS",
  CRRT: "CARET",
  COLN: "COLON",
  CMMA: "COMMA",
  K_COPY: "COPY",
  K_CUT: "CUT",
  C_BRIGHTNESS_DEC: "C_BRI_DN",
  C_BRI_DEC: "C_BRI_DN",
  C_BRIGHTNESS_INC: "C_BRI_UP",
  C_BRI_INC: "C_BRI_UP",
  M_EJCT: "C_EJECT",
  M_MUTE: "C_MUTE",
  M_NEXT: "C_NEXT",
  C_PLAY_PAUSE: "C_PP",
  M_PLAY: "C_PP",
  C_PREVIOUS: "C_PREV",
  M_PREV: "C_PREV",
  M_STOP: "C_STOP",
  C_VOLUME_DOWN: "C_VOL_DN",
  M_VOLD: "C_VOL_DN",
  C_VOLUME_UP: "C_VOL_UP",
  M_VOLU: "C_VOL_UP",
  PERIOD: "DOT",
  DARW: "DOWN",
  BANG: "EXCL",
  GRAV: "GRAVE",
  RABT: "GT",
  POUND: "HASH",
  INT_RO: "INT1",
  INT_KANA: "INT2",
  INT_KATAKANAHIRAGANA: "INT2",
  INT_YEN: "INT3",
  INT_HENKAN: "INT4",
  INT_MUHENKAN: "INT5",
  INT_KPJPCOMMA: "INT6",
  KMIN: "KP_MINUS",
  KP_SUBTRACT: "KP_MINUS",
  KMLT: "KP_MULTIPLY",
  KP_NLCK: "KP_NUM",
  KPLS: "KP_PLUS",
  KDIV: "KP_SLASH",
  GUI: "K_APP",
  K_CMENU: "K_APP",
  K_CONTEXT_MENU: "K_APP",
  LANG1: "LANGUAGE_1",
  LANG_HANGEUL: "LANGUAGE_1",
  LANG2: "LANGUAGE_2",
  LANG_HANJA: "LANGUAGE_2",
  LANG3: "LANGUAGE_3",
  LANG_KATAKANA: "LANGUAGE_3",
  LANG4: "LANGUAGE_4",
  LANG_HIRAGANA: "LANGUAGE_4",
  LANG5: "LANGUAGE_5",
  LANG_ZENKAKUHANKAKU: "LANGUAGE_5",
  LANG6: "LANGUAGE_6",
  LANG7: "LANGUAGE_7",
  LANG8: "LANGUAGE_8",
  LANG9: "LANGUAGE_9",
  LCUR: "LBRC",
  LARW: "LEFT",
  LEFT_COMMAND: "LGUI",
  LEFT_META: "LGUI",
  LEFT_WIN: "LGUI",
  LMETA: "LGUI",
  LPRN: "LPAR",
  LABT: "LT",
  NUM_0: "N0",
  NUM_1: "N1",
  NUM_2: "N2",
  NUM_3: "N3",
  NUM_4: "N4",
  NUM_5: "N5",
  NUM_6: "N6",
  NUM_7: "N7",
  NUM_8: "N8",
  NUM_9: "N9",
  NON_US_BACKSLASH: "NUBS",
  NON_US_BSLH: "NUBS",
  NON_US_HASH: "NUHS",
  PRCT: "PRCNT",
  PRSC: "PSCRN",
  K_PASTE: "PSTE",
  RCUR: "RBRC",
  RIGHT_COMMAND: "RGUI",
  RIGHT_META: "RGUI",
  RIGHT_WIN: "RGUI",
  RMETA: "RGUI",
  RARW: "RIGHT",
  RPRN: "RPAR",
  SCLK: "SLCK",
  APOS: "SQT",
  APOSTROPHE: "SQT",
  ASTRK: "STAR",
  SYS_PWR: "SYSTEM_POWER",
  SYS_SLEEP: "SYSTEM_SLEEP",
  TILD: "TILDE",
  K_UNDO: "UNDO",
  UARW: "UP",
};

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && !Array.isArray(value);
/** `list` with `change` applied to each object in it; anything else, and a list that is not one, kept as it is. */
const each = (list: unknown, change: (entry: Node) => Node): unknown =>
  Array.isArray(list) ? list.map((entry: unknown) => (isNode(entry) ? change(entry) : entry)) : list;

/** A binding with its keycode parameters renamed, at any depth (`LG(PERIOD)`). */
function renamed(binding: Node): Node {
  if (!Array.isArray(binding.params)) return binding;
  return {
    ...binding,
    params: each(binding.params, (param) => {
      const known = typeof param.value === "string" ? ZMK_KEY_ALIASES[param.value] : undefined;
      return renamed(known ? { ...param, value: known } : param);
    }),
  };
}

const withBinding = (entry: Node): Node => (isNode(entry.binding) ? { ...entry, binding: renamed(entry.binding) } : entry);
const withBindings = (entry: Node): Node => ({ ...entry, bindings: each(entry.bindings, renamed) });

/** Every place a MoErgo file binds a key: the layers, combos, macros, tap dances and mod-morph cases. */
function read(document: Node): Node {
  return {
    ...document,
    layers: Array.isArray(document.layers) ? document.layers.map((layer: unknown) => each(layer, renamed)) : document.layers,
    combos: each(document.combos, withBinding),
    macros: each(document.macros, withBindings),
    tapDances: each(document.tapDances, withBindings),
    modMorphs: each(document.modMorphs, (entry) => ({ ...entry, cases: each(entry.cases, withBinding) })),
  };
}

/** `text` with every ZMK name the converter refuses written as the name it reads
 *  for the same key. The same text when there is none, or when it is not MoErgo JSON. */
export function withKnownKeyNames(text: string): string {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return text; // TOML, or broken: the reader says why
  }
  if (!isNode(document)) return text;
  const result = read(document);
  return JSON.stringify(result) === JSON.stringify(document) ? text : JSON.stringify(result, null, 2);
}
