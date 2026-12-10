# Module specs

One page per module: what it promises, its files and the tests that hold it. Written from the code; when a page and the code disagree, the tests decide and the page is fixed in the same change. Screens have their own pages in [ui/](ui/README.md).

| Module | Spec | Code |
|---|---|---|
| The write path: read, plan the difference, write, read back | [sync.md](sync.md) | `src/sync/`, `src/workbench/draft/send.ts` |
| The draft: what you want beside its base, the history, Draft and Live | [draft.md](draft.md) | `src/workbench/draft/`, `src/workbench/apply.ts`, `src/ui/draft/` |
| The reference graph and how each behavior is used | [graph-and-usage.md](graph-and-usage.md) | `src/domain/`, `src/workbench/usage.ts` |
| Operations and Flows | [operations-and-flows.md](operations-and-flows.md) | `src/operations/`, `src/workbench/flows.ts`, `flows/` |
| Capabilities: what a keyboard can do | [capabilities.md](capabilities.md) | `src/capabilities/`, `src/ui/use-capabilities.ts` |
| The session and the promises every one keeps | [session.md](session.md) | `src/session/`, `src/session/contract.ts` |
| GitHub and URL import: normalizing, downloading and importing a public layout link | [url-import.md](url-import.md) | `src/config/url-import.ts`, `src/ui/UrlImportDialog.tsx`, `src/ui/FileMenus.tsx`, `src/ui/ConnectScreen.tsx` |

Still to write, in this order: Guard (`src/domain/guard.ts`, `src/ui/guard/`), layout files and imports (`src/config/`), board profiles (`src/model/boards/`), the Magic Clipboard (`src/model/clip.ts`, `src/operations/paste-*.ts`), lighting (`src/model/lighting/`), layer rewrites (`src/layers/`), Try out (`src/workbench/io-try-out.ts`).
