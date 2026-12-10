// Static render tests for the read-only code dock in both voices: on a board
// with document tools (waiting for the async layout file) and on a board
// without layout files (Rynk notation fallback).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ConnectedBundle } from "../../model/workbench-state";
import { memorySession } from "../../session/mock/board";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import type { RynkSession } from "../../session/types";
import { renderInWorkbench } from "../../test/workbench";
import { speak, VOICES } from "../../test/voices";
import { initialWorkbenchState } from "../../workbench";
import { openBundle } from "../../workbench/open";
import { termFor } from "../terms";
import { CodeDock } from "./CodeDock";

let glove80Session: RynkSession;
let glove80Bundle: ConnectedBundle;
let plainSession: RynkSession;
let plainBundle: ConnectedBundle;

beforeAll(async () => {
  glove80Session = memorySession(glove80Board, "offline");
  glove80Bundle = await openBundle(glove80Session);
  plainSession = memorySession(plain36Board, "mock");
  plainBundle = await openBundle(plainSession);
});

afterAll(async () => {
  await glove80Session.close();
  await plainSession.close();
});

describe.each(VOICES)("CodeDock in the %s voice", (voice) => {
  beforeEach(() => speak(voice));

  it("shows the loading state and explains the disabled Copy button while the layout file renders", () => {
    const state = { ...initialWorkbenchState(glove80Bundle), uiLayer: 0 };
    const html = renderInWorkbench(<CodeDock width={380} />, { bundle: glove80Bundle, state });
    expect(html).toContain(termFor("codeDock.title", voice));
    expect(html).toContain(termFor("codeDock.readOnly", voice));
    expect(html).toContain(termFor("codeDock.writing", voice));
    expect(html).toContain('data-testid="code-dock-loading"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain(`aria-label="${termFor("codeDock.close", voice)}"`);
  });

  it("falls back to Rynk notation with a note on a board whose layouts are not files", () => {
    const state = { ...initialWorkbenchState(plainBundle), uiLayer: 0 };
    const html = renderInWorkbench(<CodeDock width={380} />, { bundle: plainBundle, state });
    expect(html).toContain(termFor("codeDock.title", voice));
    expect(html).toContain(termFor("codeDock.noFile", voice));
    expect(html).toContain('data-testid="code-dock-fallback"');
    expect(html).toContain('data-testid="code-dock-text"');
    expect(html).toContain("# Base");
    expect(html).not.toContain('aria-disabled="true"');
  });
});
