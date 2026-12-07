# 0060. A render error shows the crash screen, and its layout is saved as Save saves it

**Status:** Accepted

**History:** Accepted. Ports GLIDE's crash screen (`dev/ui/crashScreen.jsx`) for todo 23.

## Context

An error while rendering left a blank page: the layout you had, drafted or not, was gone with it, and there was nothing to report. GLIDE shows the error to copy and the layout as it was just before, to download.

## Decision

- **The guard wraps the app, the messages stay beside it** (`src/main.tsx`): `CrashGuard` (`src/ui/CrashScreen.tsx`) catches a render error anywhere in the app and shows the crash screen; `MessageHost` is outside it, so Guard can still stop or ask about the download.
- **The layout as it was just before:** the workbench's document transfer keeps its bundle, state and file after each render (`src/ui/crash-kept.ts`, a workbench store). The guard takes it the moment it catches the error, before the workbench's clean-up ends the store; the render that failed is not in it.
- **Saved as Save saves it:** one function renders the file Save writes (`renderSave`, `src/workbench/save-file.ts`) and one downloads it as Guard allows (`downloadSaved`, `src/ui/save-download.ts`, ADR 0036); Save and the crash screen both use them. A board without document tools (the plain 36) offers no download: the screen says to reload.
- **The error to copy:** the error's stack, React's component stack and the browser. Its words are in `ui/terms.ts`; the crash ends the workbench, so a pill's voice ends with it and the screen speaks the voice saved in Settings.

## Alternatives

- A guard inside the workbench only: an error in the connect screen or the shell would still blank the page.
- Saving the layout to the browser on a crash: a layout kept where the person does not look; a download is what GLIDE does and what the person can open again.

## Consequences

- A crash in Live loses nothing the keyboard already has; a crash in Draft keeps the draft in the downloaded file, which opens again as it was.
- An error outside rendering (an event handler, a promise) is not caught here; those already end in a report or a toast.

## Kept true by

`src/ui/CrashScreen.click.test.tsx`
