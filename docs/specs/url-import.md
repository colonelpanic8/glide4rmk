# GitHub and URL import

Opening or importing a public TOML or MoErgo JSON layout file by pasting its link (todo 36). Decisions it follows: ADR 0011, 0012, 0019, 0023 and 0047.

## What it promises

- **Pure link normalization and validation** (`parseLayoutUrl` in `src/config/url-import.ts`):
  - `github.com/<owner>/<repo>/blob/<ref>/<path>` and `/raw/<ref>/<path>` normalize to `raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>`.
  - `raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>` is accepted directly.
  - `gist.github.com/<user>/<gistId>` (including revision links, `/raw` links, userless `/<gistId>`, and `#file-*-toml`/`#file-*-json` fragments) normalizes to `gist.githubusercontent.com/.../raw...`; `gist.githubusercontent.com` raw links are accepted directly.
  - Direct public `http://` and `https://` links ending in `.toml` or `.json` are accepted.
  - Empty input, malformed URLs, non-http(s) schemes, credentialed URLs, GitHub repo/folder pages, Gist profile pages, and non-`.toml`/`.json` files are rejected before any network request with consequence-first messages.
- **Clean downloads** (`fetchLayoutFromUrl` in `src/config/url-import.ts`):
  - Uses a simple `fetch` request without custom headers to avoid unnecessary CORS preflights.
  - Rejects HTTP errors (404, 401/403, other status codes), network/CORS errors, HTML responses, empty files, and responses larger than 5 MB with consequence-first messages.
  - Supports cancellation via `AbortSignal`; closing or cancelling the dialog aborts an in-flight download.
- **One import path:**
  - From the start screen (`src/ui/ConnectScreen.tsx`), **Open from link…** downloads the file and hands `{ name, text }` to `App.tsx`'s `openOffline`, opening it on its own board.
  - From the top bar (`src/ui/FileMenus.tsx`), **Open ▾** / **Import ▾** → **From GitHub or a link…** downloads the file in `UrlImportDialog` and hands `{ name, text }` to `useDocumentTransfer().importSource` (`src/ui/transfer-actions.ts`):
    - Offline (no keyboard connected): opens the layout in place of the open one, asking first when the open layout was edited (ADR 0047).
    - Connected keyboard: parses and commits once through `io.importLayout`, Guard, Draft/Live, and `sync/` (ADR 0011, 0012, 0019, 0023), showing the result or parse/limit errors in `TransferReportPanel`.
  - `useDocumentTransfer().importUrl` checks board document-tool support before touching the network.
- **Two voices:** all dialog and menu copy comes from `src/ui/terms.ts` (`urlImport.*`).

## Files

| File | Job |
|---|---|
| `src/config/url-import.ts` | `parseLayoutUrl`, `fetchLayoutFromUrl`, `ResolvedLayoutUrl`, `FetchedLayout`, `LayoutText` |
| `src/ui/UrlImportDialog.tsx` | Modal dialog for pasting a link, inline validation/download errors, abort on cancel |
| `src/ui/FileMenus.tsx` | Split **Open ▾** / **Import ▾** menu with **From a file…** and **From GitHub or a link…** |
| `src/ui/ConnectScreen.tsx` | **Open from link…** action beside **Open a layout file** |
| `src/ui/transfer-actions.ts` | `LayoutSource`, `importSource`, `importUrl` on `DocumentTransfer` |
| `src/App.tsx` | `loadOffline`, `openOffline`, `reopenOffline` accepting local `File` or downloaded `LayoutText` |

## Tests

`src/config/url-import.test.ts`, `src/workbench/url-import.test.ts`, `src/ui/github-import.click.test.tsx`, `src/ui/transfer-actions.test.tsx`, `src/ui/FileMenus.test.tsx`, `src/ui/ConnectScreen.test.tsx`.

## Known limits

- Only public files on hosts that allow browser downloads (CORS) can be opened by link; private repositories and authenticated pages are refused.
- Single layout files only (`.toml` or MoErgo `.json`); RMK's layout files have no includes to follow.
