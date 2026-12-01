# 0056. Device settings skip the draft

**Status:** Accepted

## Context

ADR 0055 put every Live edit on the write path and made `src/architecture/live-writes.ts` fail on any session write in `workbench/io-*.ts`. Three things on the Device screen still called the session from `ui/device/`: choosing, forgetting and forgetting every Bluetooth profile (`BleCard.tsx`), whether the cable picks the output (`AutoSwitchToggle.tsx`) and the split link's latency (`SplitLatencyCard.tsx`). Nothing said whether they belong in the draft. The Follow-the-cable row also showed on any keyboard that answered, Bluetooth or not.

## Decision

- **A device setting is what `session.device` (`DeviceOps`) writes**: the radio, the link between the halves, the power and the reboot. None of it is in a layout file or in `KeyboardImage`, and none of it changes what a key, a layer or a light does. Only those may skip the draft.
- **They skip the draft, Undo and Guard, and go through `io` at once in both modes** (`workbench/io-device.ts`): `switchBleProfile`, `forgetBleProfile`, `forgetAllBleProfiles`, `setFollowCable`, `setSplitLatency`. Each refuses what the keyboard lacks (from capabilities: Bluetooth profiles, a split) and a file, and the Bluetooth ones read the connection back and dispatch it, so the screen only shows it.
- **Anything a layout file keeps is not a device setting**, however device-like it sounds (lights on or off, wake layers, behavior timing): it joins `KeyboardImage` and goes through the draft (ADR 0018, 0055).
- **The guard follows the line:** `live-writes.ts` lets `io-device.ts` write `session.device` and nothing else, and every other io part write neither.
- **What the screen offers comes from capabilities and offers (ADR 0054):** Bluetooth's card, its line in Connection and Follow the cable ask for the `device.bluetooth` offer (Bluetooth, and a keyboard on the other end, not a file); the latency card for `device.splitLatency`. A board without them shows none of them.

## Alternatives

- Device settings in the draft: a profile switch or a latency is about the link now, not the layout; sending it later, or undoing it, means nothing, and a file has nowhere to keep it.
- Leave the calls in the screens: a Flow or WebMCP could not reach them, and every screen would word its own refusal.

## Consequences

- A new device setting is a `DeviceOps` method and an `io-device.ts` method; it is never drafted. Something a layout should keep goes in `KeyboardImage` instead.
- Reboot and wipe are device settings by this rule and moved to `io-device.ts` with the rest.

## Kept true by

`src/architecture/live-writes.test.ts`, `src/workbench/io-device.test.ts`, `src/ui/device/DeviceMode.test.tsx`, `src/ui/device/device-settings.click.test.tsx`
