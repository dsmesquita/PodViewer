export const levels = [
  { value: 2, name: "Learning" },
  { value: 3, name: "Working" },
  { value: 4, name: "Experienced" },
] as const;

/** Unknown values (such as legacy Expert ratings above 4) read as no level. */
export const levelFor = (value?: number) =>
  levels.find((level) => level.value === value);

/** Clicking a level cell selects it; clicking the selected cell clears the rating (0). */
export const toggleLevel = (current: number | undefined, level: number) =>
  levelFor(current)?.value === level ? 0 : level;

/** Catalog skills with the member's rated skills first, each group in catalog order. */
export function gridSkills(
  skills: string[],
  rating: (skill: string) => number | undefined,
): string[] {
  const rated = skills.filter((skill) => levelFor(rating(skill)));
  return [...rated, ...skills.filter((skill) => !rated.includes(skill))];
}
