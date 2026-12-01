import { describe, expect, it } from "vitest";
import type { KeyAction } from "../../model/action-types";
import { glove80Board } from "../../session/mock/glove80";
import { plain36Board } from "../../session/mock/plain36";
import { renderOnBoard } from "../../test/workbench";
import { ActionEditor } from "./ActionEditor";

const lightKey = { Single: { Light: "BrightnessUp" } } as unknown as KeyAction;
const editor = (current: KeyAction) => <ActionEditor current={current} numLayers={3} onCommit={() => {}} />;

describe("the key picker's tabs and keys follow the keyboard's capabilities", () => {
  it("offers lighting and Bluetooth keys only where the keyboard has them", async () => {
    const glove = await renderOnBoard(glove80Board, editor("No" as KeyAction));
    for (const shown of ["Output brightness +", "Output · Bluetooth", "Combos · toggle"]) expect(glove).toContain(shown);
    const plain = await renderOnBoard(plain36Board, editor("No" as KeyAction));
    for (const hidden of ["Output brightness", "Output · Bluetooth", ">Lighting<"]) expect(plain).not.toContain(hidden);
    expect(plain).toContain("Combos · toggle");
  });

  it("offers Lighting on a Glove80 and opens a lighting key on it", async () => {
    const html = await renderOnBoard(glove80Board, editor(lightKey));
    expect(html).toContain(">Lighting<");
    expect(html).toContain("Protocol actions");
  });

  it("offers no Lighting tab on a board without RGB; a lighting key there opens on Keys", async () => {
    const html = await renderOnBoard(plain36Board, editor(lightKey));
    expect(html).not.toContain("Protocol actions");
    expect(html).not.toContain("Output brightness");
    for (const tab of [">Macros<", ">System<"]) expect(html).toContain(tab);
  });
});
