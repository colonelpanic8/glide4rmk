# Style guide

How GLIDE4RMK looks and speaks, in one page. Each rule names the test that enforces it; a rule without a test says so. The look follows GLIDE's (ADR 0008, 0014).

## Colours (`src/ui/theme/colours.test.ts`, `src/ui/theme/themes.test.ts`)

- **Only theme tokens:** Tailwind classes made from them (`text-ink`, `text-mute`, `bg-panel`, `border-line`, `bg-accent` …) or `var(--color-…)`. Never a hex value, an `rgb()`, or Tailwind's palette (`text-red-400`).
- **Six themes, as data** (`src/ui/theme/themes.ts`, GLIDE's twelve main colours each). A new token is declared in `src/index.css` `@theme` and given a value in `themeTokens`; every theme must set exactly the declared tokens.
- **Every theme stays legible:** each text token on each surface meets its contrast minimum, and every special-key colour has readable text.
- The exceptions are data, not style: a key's light and an effect's colours are the person's.

## Type (`src/ui/theme/typography.test.ts`)

| Class | Size | Use it for |
|---|---|---|
| `text-caption` | 10 px | Badges, chips, ALL-CAPS labels |
| `text-small` | 11 px | Hints and secondary lines, counts under a title |
| `text-body` | 12 px | Panels and lists, most buttons |
| `text-ui` | 13 px | Inputs, tabs, row titles: what you click or type in |
| `text-title` | 15 px | Window and dialog titles |
| `text-heading` | 20 px | Start screen, result headlines |
| `text-display` | 30 px | One large glyph; nothing else |

No other size, Tailwind's own (`text-xs`) or free (`text-[11px]`). Fonts: Inter for text, JetBrains Mono for code and key names, both shipped in `src/assets/fonts`. Key legends size themselves (`src/ui/keyface/`).

## Keys and modifiers (`src/architecture/modifier-text.test.ts`, `src/ui/keyface/keyFace.test.ts`)

- **What a key shows is decided once**, in `keyFace` (`src/ui/keyface/keyFace.ts`); the canvas, the hover card, the lists and the picker draw what it returns, never decide it.
- **Modifiers read as the computer chosen in Settings writes them**, everywhere: key faces, slots, lists, messages. Text goes through `useKeyText` / `useTextContext` (`src/ui/useKeyText.ts`) and `src/ui/keyface/modifiers.ts`. No ⌘ ⌥ ⌃ ⇧ written in code.
- The app's own shortcuts (`appShortcut`) follow the computer the page runs on, not the Settings choice.

## Words (`src/architecture/wording.test.ts`, `src/ui/wording-screens.test.tsx`, `src/ui/terms.test.ts`)

- **The app's own words come from `useTerms`** (`src/ui/terms.ts`); no screen writes a word the table holds, in either voice.
- **Two voices** (ADR 0006, 0040): RMK's (Morse, Forks, Profiles, LED) and Friendly (Tap patterns, Conditional keys, Tap timing, Key). The Friendly | RMK pill (`src/ui/WordingPill.tsx`) switches them on the screen in use. A screen you touch is tested in both (`VOICES`, `speak`, `src/test/voices.ts`). Where each screen stands: [wording.md](wording.md).
- **A word that is also a plain word elsewhere** (Tap, Hold, Delete) gets a term of its own only where the voices differ.
- **Less text.** A control that explains itself needs no hint. *(No test.)*

## Messages (`src/ui/messages/store.test.ts`, `src/ui/messages/MessageHost.test.tsx`, `src/ui/kit-button.test.tsx`)

- **Consequence first.** "2 changes sent: the keyboard has them all", "Send overwrites 3 changes made on the keyboard". Not "Error:", not "Successfully". *(No test.)*
- **Keys by layer and name, never by number** where a name exists: "Nav, which has 12 keys", a combo by its label (ADR 0048). *(No test.)*
- **A question before what cannot be undone:** `askConfirm` (`src/ui/messages/store.ts`), with a confirm label that says what happens ("Discard", "Send anyway"). **A note that something happened:** `showToast`. Never `window.confirm` or `alert`.
- **Apply says where it writes:** "Apply to the keyboard", "Add to the draft" or "Apply to the layout", from `useApplyLabel` (`src/ui/draft/useApplyLabel.ts`), never a bare "Apply" (`src/ui/draft/useApplyLabel.click.test.tsx`).
- **A greyed-out button says why:** `<Button disabled reason="…">` (`src/ui/kit.tsx`), focusable, its reason as its title.

## Guard's voice (`src/ui/guard/guardIo.test.ts`, `src/workbench/guard.test.ts`, `src/workbench/guard-io.test.ts`, `src/ui/messages/MessageHost.test.tsx`)

- Guard speaks with its label (`GuardLabel`): `askConfirm({ guard: true, … })`, `showToast(…, { guard: true })`. Its words are in `src/ui/guard/words.ts`.
- It **stops** (nothing changes, a toast says what would have broken) or **asks** (made only after a yes); it says nothing when nothing breaks. It names what breaks, then where: "This cuts off Nav, which has 12 keys", with the places as details and Show me where it helps.
- It blames only what the change itself breaks, never a layout that was already odd (ADR 0011).

## Layout (`src/architecture/file-size.test.ts` for code; the rest has no test)

- Lists with row actions use `RowMenu` (`src/ui/RowMenu.tsx`): right-click, long press and ⋮ open the same menu.
- Resizable panes use `src/ui/panes.tsx`; the person's choices (panel sides, sizes) are preferences (`src/ui/preferences.ts`), kept with `src/ui/settings.ts`.
- Files stay under 500 lines, split by job.
