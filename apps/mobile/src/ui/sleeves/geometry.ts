export type Point = readonly [x: number, y: number];

const round = (value: number) => Math.round(value * 100) / 100;

/** Angle in degrees, 0 is to the right and 90 is down. */
export function polar([x, y]: Point, radius: number, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return [round(x + radius * Math.cos(angle)), round(y + radius * Math.sin(angle))];
}

export const polygon = (points: readonly Point[]): string => `M${points.join('L')}Z`;

/** A closed, flowing shape that bends towards each point. */
export function blob(points: readonly Point[]): string {
  const middle = (a: Point, b: Point): Point => [
    round((a[0] + b[0]) / 2),
    round((a[1] + b[1]) / 2),
  ];
  const start = middle(points[points.length - 1]!, points[0]!);
  const curves = points.map(
    (point, index) => `Q${point} ${middle(point, points[(index + 1) % points.length]!)}`,
  );
  return `M${start}${curves.join('')}Z`;
}
