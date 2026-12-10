import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { searchForWorkspaceRoot } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// `npm run wasm` materializes each of these as a symlink to the exact
// flake-pinned Nix output. Vite resolves the symlink before enforcing its
// serving boundary, so every one of those immutable outputs has to be allowed by
// name — miss one and its `.wasm` is served as a 403, which surfaces in the
// browser as the thoroughly unhelpful "Failed to execute 'compile' on
// 'WebAssembly': HTTP status code is not ok".
const wasmRoots = ["rynk-wasm", "moergo-config-wasm"].map((pkg) =>
  realpathSync(new URL(`./src/vendor/${pkg}`, import.meta.url)),
);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: "flows",
              test: /[\\/]src[\\/](operations[\\/]flows|workbench[\\/]flow)/,
              includeDependenciesRecursively: false,
              priority: 15,
            },
            {
              name: "app-shared",
              minShareCount: 2,
              tags: ["$initial"],
              priority: 10,
            },
            {
              name: "workbench-shared",
              minShareCount: 2,
              includeDependenciesRecursively: false,
              priority: 5,
            },
          ],
        },
      },
    },
  },
  test: {
    // tests/e2e is Playwright's (npm run e2e).
    exclude: [...configDefaults.exclude, "**/.worktrees/**", "tests/e2e/**"],
    // Both wasm modules loaded once per test file, as openBundle loads them
    // before any workbench opens in the app; simulated boards without latency.
    setupFiles: ["src/test/setup.ts"],
  },
  server: {
    fs: {
      allow: [searchForWorkspaceRoot(projectRoot), ...wasmRoots],
    },
  },
});
