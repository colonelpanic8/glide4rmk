# Review & send

## Purpose

Says, always, whether the keyboard has your changes, and sends them. Draft or Live is chosen here (ADR 0010, 0022); what Send does is [the write path](../sync.md).

## Diagram

```
Top bar, right:  [ Glove80 · USB  Draft ▾ ]  3 changes  [Discard] [Review & send]
                                 └─ popover: Draft / Live, each with one sentence

Review & send window
+--------------------------------------------+
| Send to Glove80                         x  |
| 3 changes not on the keyboard yet.         |
| • Keys on Base        2 keys      Discard  |
| • Combos              1 combo     Discard  |
| (what writes at once, in one line)         |
|                 [Keep editing] [Send 3 changes] |
+--------------------------------------------+
```

## Parts

| Part | Files |
|---|---|
| Connection chip: keyboard and transport, Draft or Live, the count, Discard, Review & send | `src/ui/draft/ConnectionChip.tsx` |
| Review window: groups by area and layer, each with Discard | `src/ui/draft/ReviewWindow.tsx`, `src/workbench/draft/changes.ts`, `layer-change.ts` |
| Send, Discard, turning Live on | `src/ui/draft/useDraft.ts`, `src/workbench/draft/send.ts` |
| The other half after a send that changed lights (ADR 0064) | `src/ui/draft/OtherHalfPill.tsx`, `src/workbench/draft/other-half.ts` |
| Try-out lights left on the keyboard | `src/ui/draft/TryOutPill.tsx`, `src/ui/draft/useClearTryOutOnClose.ts` |
| The kept draft, Live's own send, the question before closing the page | `src/ui/draft/DraftKeeper.tsx` |
| The question before overwriting a change made on the keyboard | `src/ui/guard/words.ts` (`overwriteRequest`) |

## States

- **Up to date**, **N changes** (Discard, Review & send), **sending** ("Sending N changes…"; while the layer lights go, "Sending scene cells… N of M left", then "The keyboard is storing M scene cells…" until it answers), **link lost** (the changes are kept for when it is back), **a file** (changes are kept when you save it).
- **Live:** no count; waiting lights and rules go after a pause.
- **The other half:** after a send that changed lights, on a split keyboard that says, the chip shows "Other half: old lights" (Friendly: "Other half has old lights") while the keyboard reports its other half has not taken them, or "Other half not linked" (Friendly: "Other half not connected"), its title saying why, with **Check again**. Nothing while it is current.
- **Try-out lights left on:** when the keyboard still shows try-out lights and Try out is off (from an earlier visit, or with no lifetime), the chip shows "Try-out lights on" (Friendly: "Tried-out lights still on"), its title saying they sit over the saved lights, with **Clear**, which takes them off without turning Try out on. Closing the window clears them, best effort.

## Actions and messages

- Draft: "Changes stay here until you send them. Best for several changes at once." Live: "Each change goes to the keyboard as you make it."
- Window: "Send to {keyboard}", "{N} changes not on the keyboard yet." or "Nothing to send: the keyboard has every change."; buttons "Keep editing", "Send {N} changes" (disabled: "Nothing to send", "Sending").
- Group titles: "Keys on {layer}", "Encoders on {layer}", the kinds' terms, "Layer scenes on {layer}" (Friendly "Layer lights on {layer}"), "Lighting rules" ("Status lights"), "Layer names and order", "Tap-hold profiles", "Pointing", "Keyboard settings", "RGB settings" ("Lights and effects"). Undo's label and Guard's overwrite question name lights the same way (ADR 0068).
- A layer move, delete or add is one line, "Layers: “Games” deleted, 1 layer moved" with "{N} changes, the moved layers' keys and lights and what names them": the keys, combos, tap patterns, forks, settings and lights it only rewrote have no line of their own. Its Discard takes all of that back; an edit made since stays and keeps naming its layer. Another line's Discard, while the layer change stays, puts the keyboard's value where the layers are now (ADR 0062).
- After Send: "{N} changes sent: the keyboard has them all", or "{N} changes could not be sent and stay in the draft…: try Send again". When the keyboard stopped answering, its own message alone: "Nothing was saved: the keyboard did not answer in 120 s while storing …, so the link was closed. Your changes stay in the draft: connect again and Send, which sends only what the keyboard does not have."
- Discard all: "Discard {N} changes?" / "They are not on the keyboard, and they will be gone. The keyboard keeps what it has."
- Turning Live on: "Send each change to the keyboard at once?", confirmed with "Turn on Live".
- Overwrite (Guard): "Send overwrites {N} changes made on the keyboard", "Send anyway" / "Don't send".

## What adapts

Groups appear only for what the keyboard has (encoders, lighting, pointing); a file has no Live.

## Tests

`src/ui/draft/ConnectionChip.test.tsx` (the sending words), `Send.click.test.tsx` (and the message when the keyboard stops answering), `ReviewWindow.click.test.tsx` (discarding a layer move), `DraftKeeper.click.test.tsx`, `later.test.ts`; `src/workbench/draft/send.test.ts`, `changes.test.ts`, `layer-change.test.ts`.
