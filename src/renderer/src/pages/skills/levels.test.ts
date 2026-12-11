import { describe, expect, it } from "vitest";
import { gridSkills, toggleLevel } from "./levels";

describe("skill level grid", () => {
  it("selects a level and clears it when the checked cell is clicked again", () => {
    expect(toggleLevel(undefined, 3)).toBe(3);
    expect(toggleLevel(2, 4)).toBe(4);
    expect(toggleLevel(4, 4)).toBe(0);
    // Legacy values above 4 read as unrated, so a click sets the level.
    expect(toggleLevel(5, 4)).toBe(4);
  });
  it("lists the member's rated skills first, keeping catalog order", () => {
    const ratings: Record<string, number> = { SQL: 3, Validation: 2, Old: 9 };
    expect(
      gridSkills(["TypeScript", "Validation", "Old", "SQL"], (s) => ratings[s]),
    ).toEqual(["Validation", "SQL", "TypeScript", "Old"]);
  });
});
