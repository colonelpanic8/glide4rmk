# Glossary

One word, one meaning. Code, docs and screens use these terms. The app's own words, in both voices, are in `src/ui/terms.ts`; where the voices differ, both are given here as RMK / Friendly.

- **Flow:** a `.flows` file (`flows/`): a jq script with a title and choices that reads the keyboard's description and gives back operations, run as one change. See ADR 0025.
- **Capability:** a declared unit of keyboard functionality (for example `lighting.rules`) with limits and semantics. See ADR 0002.
- **Offer:** the answer to "is this feature shown here, and why", across board, firmware and environment (ADR 0002, 0003; not built: todo 14).
- **Board profile:** what a board is, in one place: its id, geometry, LEDs, labels, key groups, add-ons, Magic layer and document tools (`src/model/boards/`, ADR 0037). A simulated board's own data is a `BoardSpec` (`src/session/mock/`).
- **Sync:** bringing the keyboard to the layout you want by writing only what differs from a fresh read of it (ADR 0012, [specs/sync.md](specs/sync.md)).
- **Three-way check:** before writing, each changed item is compared with what it was based on and with what the keyboard holds now; a change made on both sides is shown first.
- **GLIDE4RMK Guard:** what keeps a layout from being broken: one gate every key write passes, which stops or asks only when a change breaks something (ADR 0011); it also reads every saved file back, so a file that would not open again as saved is never written unnoticed (ADR 0036).
- **Reach:** how far a capability's change goes: `device` (live over the link) or `build` (only by rebuilding the firmware).
- **Edge table:** the one list of places a reference can live (`src/domain/sources.ts`). The graph is derived from it.
- **Draft:** the changes not on the keyboard yet: the difference, item by item, between what you want and what the keyboard held at the last read (the base). In Draft mode they wait for Send; in Live mode they go at once (ADR 0010, 0018).
- **Live:** the mode in which each change goes to the keyboard as you make it; what waits (Paint strokes, rules, pointing) goes once edits pause, without asking (ADR 0022).
- **Send / Review & send:** writing the draft to the keyboard through the one write path; Review & send lists the changes first, each group with its own Discard.
- **Base:** what the keyboard (or the file) held at the last read, item by item (ADR 0022).
- **Based on:** for a drafted item the keyboard changed since, the value the draft started from; Send's three-way check compares with it.
- **Commit:** one change to what you want, one Undo step: an edit, an operation's result, an import (ADR 0018, 0023).
- **Operation:** a named change from one image of the keyboard to the next, in the catalog Flows and WebMCP will call (ADR 0019).
- **Plan:** the ordered steps that make the keyboard match what you want; keys are written by whole rows (ADR 0021).
- **Adapter:** a layout file format's reader and writer for a board (`src/config/adapters.ts`).
- **Wire type:** a data shape defined by the protocol package. Screens must not use them.
- **Domain type:** a data shape defined by the app's own model.
- **Baseline (ratchet):** the recorded set of known boundary violations; it may only shrink.
- **Key light** (RMK voice: Key lighting): each key's own light, per layer: Off, a Color, Layer below or a Status light. Set in the key editor's Key light tab or with Paint (ADR 0016). Never "key colours"; no longer "RGB Lighting", which named four places.
- **The RGB tabs:** Layout properties' lighting tabs, one source or job each (ADR 0068): RGB Overview (All lights), Layer scenes (Layer lights), Lighting rules (Status lights), RGB Effects (Effects) and RGB Studio.
- **Status light:** a key's light that shows the keyboard's state: a lock, a battery level, a Bluetooth profile, USB, whether RGB effects are on, or the lighting policy. Set on the key, in the key editor's Key lighting tab; it lives in the firmware's rule table (ADR 0035).
- **RGB Effects:** the firmware's effects across the whole keyboard (effect, palette, speed), chosen from a gallery of cards; "Over it" is a second effect drawn over the first, where the firmware has one.
- **Paint:** the Key lighting tab's brush: click or drag over keys to give them the tab's light; one Undo step per stroke.
- **Select (several keys):** more than one key selected on the keymap (⌘ or Ctrl with a click, Shift with a click, or the Key lighting tab's Select). A light chosen reaches them all; everything for one key acts on the last selected (ADR 0024).
- **Custom (timing):** a key light's effect with its timing in numbers: Period, Duty (Blink, in percent) or Step (Breathe), Phase. The named speeds are Fast, Normal and Slow.
- **Try out (not saved):** lights put on the keyboard at once and never stored: not in the draft, Send or Undo; gone on a restart. "Keep these lights on <layer>" stores them (ADR 0024).
- **Battery bar:** three to eight selected keys given one status light together: they light one after the other as a half's battery fills (the Key lighting tab's Status light, Battery bar).
- **Magic layer:** MoErgo's layer for controlling the keyboard (Bluetooth, USB, RGB, Bootloader), with its status lights while held; on a Glove80 or Go60 the "MoErgo Magic layer" Flow sets up the layer named Magic, or adds one (ADR 0035, 0038).
- **Behavior:** a numbered slot RMK stores that keys refer to: a macro, a Morse entry / Tap pattern, a Fork / Conditional key, or a Profile / Tap timing. Listed in the Behavior Library (ADR 0020).
- **Hold-trigger keys** (RMK: positional hold triggers; friendly: which keys can make it a hold): the keys whose press turns a pending tap-hold of a profile into a hold. Chosen on a board in the profile's editor; none follows the board default, an empty board default lets every key (ADR 0051).
- **Label:** a behavior's name and description. The keyboard stores none (a profile's name excepted); labels live beside what you want, in the browser per keyboard and in the layout file (ADR 0020).
- **Voice:** the app's words in RMK's terms (Morse, Forks, Profiles, LED) or Friendly ones (Tap patterns, Conditional keys, Tap timing, Key), switched by the Friendly | RMK pill (ADR 0006, 0040).
