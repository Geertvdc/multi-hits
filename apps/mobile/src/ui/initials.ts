/** Two characters that stand for a player: "Anna Bos" → "AB", "Kim" → "KI". */
export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => Array.from(word));
  const [first = ['?'], second] = words;
  const letters = second ? [first[0], second[0]] : first.slice(0, 2);
  return letters.join('').toUpperCase();
}
