/** What stands for a player: "Anna Bos" → "AB", "Kim" → "KI". For a team: "A-side" → "A". */
export function initials(name: string): string {
  const single = /^(\p{L})-/u.exec(name.trim());
  if (single) return single[1]!.toUpperCase();
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => Array.from(word));
  const [first = ['?'], second] = words;
  const letters = second ? [first[0], second[0]] : first.slice(0, 2);
  return letters.join('').toUpperCase();
}
