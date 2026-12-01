# GLIDE4RMK

Edit your [RMK](https://github.com/rmk-rs/rmk) keyboard in the browser: a Glove80, a Go60 or another RMK board that speaks the Rynk protocol. Change keys, layers, behaviors, lighting and device settings on the keyboard itself, or in a layout file with no keyboard attached. No install, no account; nothing leaves your computer. It looks and works like MoErgo's GLIDE.

## What you need

- **Chrome or Edge** (Web Serial, WebHID and Web Bluetooth; Firefox and Safari have none of them). On Android, Chrome over Bluetooth.
- **The keyboard paired** with this computer for Bluetooth: it answers only on an encrypted link.
- Or the **desktop app** (Windows, macOS, Linux; USB and Bluetooth) or the **Android app** (Bluetooth), which need no browser.

## Using it

- **Draft or Live.** A keyboard starts in Draft: changes stay here until **Review & send**, which lists them, writes only what differs and reads it back. In **Live** each change goes as you make it. The chip at the top right says which, and how many changes the keyboard does not have yet.
- **Your keyboard's memory is spent only on purpose.** Only what changed is written, once. Planning many changes? Stay in Draft and send them together.
- **Undo** covers every change, in Draft and Live (Ctrl/⌘+Z, Ctrl/⌘+Shift+Z). In Live the keyboard follows.
- **GLIDE4RMK Guard** stops or asks before a change that would break your layout, such as cutting a layer off from every key that reaches it, and checks every file before it is saved.
- **Keys.** Click a key; the editor below has Pick Key, Switch Layer, Other Behaviors and Key Lighting. Drag a key onto another to swap them; copy and paste keys, layers, combos and behaviors with everything they use.
- **Behaviors.** Macros, tap patterns, forks and tap timing, with names, where each is used, and a way to delete the unused ones.
- **Lighting.** Each key's own light per layer (a colour, a status light such as Caps Lock, a battery bar or a Bluetooth profile), painted with a brush; the keyboard's effects in Layout properties; Try out shows lights without saving them.
- **Flows.** Ready-made changes, such as home-row mods or the MoErgo Magic layer, run as one change you can undo.
- **Files.** Open a Glove80 or Go60 layout (TOML or MoErgo JSON); with a keyboard attached it is imported as one change. Save in any format, or for the other board (Save ▾ → For Go60… / For Glove80…): keys that have no place there are listed in a report.
- **Settings** (the cog): theme, Friendly or RMK words, your computer and its keyboard language (so keys show the characters they type), and where the panels sit. Nothing there changes the keyboard.

## When something goes wrong

- **An import that stops part-way** is not lost: it stays in the draft, kept for that keyboard. Reconnect, Restore it and Send writes only what is left.
- **A request with no answer for five seconds** closes the link, so a late answer cannot be taken for the next one. It does not by itself mean the keyboard restarted.
- **To report a problem,** keep the layout file, and copy **Device → Session diagnostics** after reconnecting. Note your firmware build, the transport (USB or Bluetooth) and whether typing also stopped. After a firmware update, reload the page as well.

## For developers

Start at [docs/START-HERE.md](docs/START-HERE.md).

## License

Apache License 2.0 ([LICENSE-APACHE](LICENSE-APACHE)) or MIT ([LICENSE-MIT](LICENSE-MIT)), at your option, as the RMK ecosystem it builds on.
