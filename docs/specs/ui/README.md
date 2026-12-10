# Screen specs

One page per screen: what it is for, a rough drawing, its parts, its states, the exact messages it shows, what adapts to the keyboard, and the tests that hold it. Written from the code; when a page and the code disagree, the code and its tests decide and the page is fixed in the same change. How GLIDE4RMK looks in general is the [style guide](../../STYLE-GUIDE.md); which screens exist is `src/ui/areas.ts`.

| Page | Covers |
|---|---|
| [keymap.md](keymap.md) | The main screen: the canvas, the key menu, the pill and clipboard bar, the key editor below |
| [behaviors.md](behaviors.md) | The Behavior Library in the side panel, All your behaviors, and the behavior editor |
| [review-and-send.md](review-and-send.md) | The connection chip, Draft and Live, Review & send, the kept draft |
| [check-layout.md](check-layout.md) | Check my layout: unreachable layers, broken references, keys that send nothing, unused behaviors, saved-file check |
| [rgb-overview.md](rgb-overview.md) | Layout properties' RGB Overview tab: the Lights switch, what is lit and how to remove it |
| [rgb-effects.md](rgb-effects.md) | Layout properties' RGB Effects tab: the effects, the effect on top, what RGB Studio left running, the background |
| [rgb-layer-lights.md](rgb-layer-lights.md) | Layout properties' Layer lights tab: each layer's lights cleared, copied or edited, the budget, how layers light |
| [rgb-status-lights.md](rgb-status-lights.md) | Layout properties' Status lights tab: status setups in Flows, your rules, the firmware's own lights |
| [rgb-studio.md](rgb-studio.md) | Layout properties' RGB Studio tab: an effect run on the keyboard or put on a layer |

Still to write, most changed first: the side panel's layers and combos (`src/ui/sidepanel/`), Layout properties (`src/ui/properties/`, apart from its five lighting tabs and RGB Studio), the top bar (`src/ui/TopBar.tsx`), the Flows window (`src/ui/flows/`), the Device screen (`src/ui/device/`), Settings (`src/ui/SettingsPanel.tsx`), the start screen (`src/ui/ConnectScreen.tsx`), the Live view (`src/ui/live/`).
