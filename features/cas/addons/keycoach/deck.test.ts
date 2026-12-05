// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { menuCommands } from "../../menus/menu-paths";
import { AGAIN, grade, next, nextDue, onTrack, pathKeys, TOP_BOX, type Deck } from "./deck";

const DAY = 86_400_000;

describe("Key Coach deck", () => {
  it("asks due cards lowest box first, then unseen ones, then nothing", () => {
    const deck: Deck = { a: { box: 2, due: 0 }, b: { box: 0, due: 5 }, c: { box: 1, due: 100 } };
    expect(next(deck, ["a", "b", "c", "d"], 10)).toBe("b");
    expect(next(deck, ["a", "c", "d"], 10)).toBe("a");
    expect(next(deck, ["c", "d"], 10)).toBe("d");
    expect(next(deck, ["c"], 10)).toBeNull();
    expect(nextDue(deck, ["c"])).toBe(100);
    expect(nextDue(deck, ["d"])).toBeNull();
  });

  it("moves a card up a box when right and back to the start when wrong", () => {
    let d = grade({}, "solve", true, 0);
    expect(d.solve).toEqual({ box: 1, due: DAY });
    d = grade(d, "solve", true, 0);
    expect(d.solve).toEqual({ box: 2, due: 3 * DAY });
    for (let i = 0; i < 10; i++) d = grade(d, "solve", true, 0);
    expect(d.solve!.box).toBe(TOP_BOX);
    expect(grade(d, "solve", false, 7).solve).toEqual({ box: 0, due: 7 + AGAIN });
    expect(grade({}, "solve", false, 0).solve!.due).toBe(AGAIN);
  });

  it("turns a menu path into keys and follows the student back and forth", () => {
    expect(pathKeys([2, 0])).toEqual(["menu", "3", "1"]);
    expect(pathKeys([9])).toEqual(["menu", "A"]);
    const want = ["menu", "3", "1"];
    expect(onTrack(want, ["menu"])).toBe(true);
    expect(onTrack(want, ["menu", "3"])).toBe(true);
    expect(onTrack(want, ["menu", "4"])).toBe(false);
  });

  it("builds the deck from the Calculator menu, each command once", () => {
    const cards = menuCommands();
    expect(cards.find((c) => c.command === "solve")).toMatchObject({ keys: "menu 3 1", top: "Algebra" });
    expect(new Set(cards.map((c) => c.command.toLowerCase())).size).toBe(cards.length);
  });
});
