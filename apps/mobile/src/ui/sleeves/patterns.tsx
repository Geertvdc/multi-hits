import type { ReactElement } from 'react';
import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { Decade, DecadeTheme } from '../../theme';
import { blob, polar, polygon, type Point } from './geometry';
import type { Random } from './random';

/**
 * Draws on a 100 by 100 sheet. The lower part can be covered by the year, so the action sits in the
 * upper 60. `id` is unique per sleeve and must prefix every gradient name.
 */
type Pattern = (random: Random, theme: DecadeTheme, id: string) => ReactElement;

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Atomic age: a sputnik star, boomerangs and small sparkles. */
const atomic: Pattern = (random, { base, accent, extra, ink }) => {
  const star: Point = [random.between(28, 72), random.between(24, 38)];
  const sheet = random.pick([base, base, extra]);
  const spot = sheet === base ? extra : base;
  const spikes = random.pick([10, 12, 14]);
  const turn = random.between(0, 30);
  const side = star[0] > 50 ? -1 : 1;

  const boomerang = (x: number, y: number, size: number, rotation: number, fill: string) => (
    <Path
      key={`${x}-${y}`}
      d="M-10-6C-4-8 0-2 0 1C0-2 4-8 10-6C14-4 12 1 8 3C4 5 3 11 0 11C-3 11-4 5-8 3C-12 1-14-4-10-6Z"
      fill={fill}
      transform={`translate(${x} ${y}) rotate(${rotation}) scale(${size})`}
    />
  );
  return (
    <>
      <Rect width={100} height={100} fill={sheet} />
      {boomerang(50 + side * 30, random.between(12, 24), 1.75, random.between(-60, 60), accent)}
      {boomerang(50 - side * 38, random.between(44, 54), 1.5, random.between(90, 200), ink)}
      {boomerang(50 + side * 24, random.between(50, 58), 1, random.between(0, 180), spot)}
      {range(spikes).map((index) => {
        const long = index % 2 === 0;
        const end = polar(star, long ? 25 : 16, turn + (index * 360) / spikes);
        return (
          <G key={index}>
            <Line
              x1={star[0]}
              y1={star[1]}
              x2={end[0]}
              y2={end[1]}
              stroke={ink}
              strokeWidth={1.1}
            />
            <Circle cx={end[0]} cy={end[1]} r={long ? 2.8 : 1.9} fill={long ? spot : accent} />
          </G>
        );
      })}
      <Circle cx={star[0]} cy={star[1]} r={6} fill={accent} />
      <Circle cx={star[0]} cy={star[1]} r={2.6} fill={ink} />
      {range(4).map((index) => {
        const x = random.between(6, 94);
        const y = random.between(6, 58);
        return (
          <Path key={index} d={`M${x} ${y - 4}l1 3l3 1l-3 1l-1 3l-1-3l-3-1l3-1z`} fill={accent} />
        );
      })}
    </>
  );
};

/** Op art: circles that slide off centre, or a bulging chequerboard. */
const opArt: Pattern = (random, { base, accent, extra }) => {
  if (random.pick([true, false])) {
    const direction = random.between(0, 360);
    const rings = 11;
    return (
      <>
        {range(rings).map((index) => {
          const [x, y] = polar([50, 31], index * 1.9, direction);
          return (
            <Circle
              key={index}
              cx={x}
              cy={y}
              r={47 - index * 4.2}
              fill={index % 2 === 0 ? extra : accent}
            />
          );
        })}
      </>
    );
  }

  const focus = random.between(32, 68);
  const redRow = random.whole(0, 4);
  // Columns get narrow near the focus, as if the sheet folds inwards there.
  const edges = [0];
  while (edges[edges.length - 1]! < 100) {
    const last = edges[edges.length - 1]!;
    edges.push(last + 1.6 + Math.abs(last - focus) * 0.24);
  }
  return (
    <>
      {edges
        .slice(0, -1)
        .flatMap((x, column) =>
          range(8).map((row) => (
            <Rect
              key={`${column}-${row}`}
              x={x}
              y={row * 12.5}
              width={edges[column + 1]! - x + 0.15}
              height={12.6}
              fill={(column + row) % 2 === 1 ? accent : row === redRow ? base : extra}
            />
          )),
        )}
    </>
  );
};

/** Sunburst rays, or thick stripes that swoop around a corner. */
const sunburst: Pattern = (random, { base, accent, extra }) => {
  const cream = '#FFF0CF';
  if (random.pick([true, false])) {
    const centre: Point = [random.between(35, 65), 62];
    const rays = random.pick([18, 22, 26]);
    const step = 360 / rays;
    return (
      <>
        {range(rays).map((index) => (
          <Path
            key={index}
            d={polygon([
              centre,
              polar(centre, 130, index * step),
              polar(centre, 130, (index + 0.5) * step),
            ])}
            fill={accent}
          />
        ))}
        {[34, 28, 22, 16].map((radius, index) => (
          <Circle
            key={radius}
            cx={centre[0]}
            cy={centre[1]}
            r={radius}
            fill={[accent, extra, '#D9481C', cream][index]}
          />
        ))}
      </>
    );
  }

  const mirrored = random.pick([true, false]);
  const lift = random.between(-6, 8);
  const stripes = [accent, '#D9481C', base, extra, cream, accent];
  return (
    <G transform={mirrored ? 'translate(100 0) scale(-1 1)' : undefined}>
      <Rect width={100} height={100} fill={cream} />
      {stripes.map((fill, index) => {
        const radius = 74 - index * 9;
        return (
          <Path
            key={index}
            d={`M-2 ${lift + 78 - radius}H30A${radius} ${radius} 0 0 1 ${30 + radius} ${lift + 78}V102H-2Z`}
            fill={fill}
          />
        );
      })}
    </G>
  );
};

/** Loose shapes on a loud colour, as on a 1980s duvet cover. */
const memphis: Pattern = (random, { accent, extra }) => {
  const x = random.between(24, 40);
  const bow = random.between(60, 78);
  const yellow = '#FFE14D';
  return (
    <>
      <Circle cx={x} cy={random.between(24, 34)} r={23} fill={accent} />
      <G transform={`rotate(${random.between(-40, 40)} ${bow} 28)`}>
        <Path d={`M${bow - 20} 28a20 20 0 0 1 40 0z`} fill={extra} />
        {range(4).map((index) => (
          <Rect
            key={index}
            x={bow - 20}
            y={31 + index * 4.6}
            width={40}
            height={2.3}
            fill={accent}
          />
        ))}
      </G>
      <Path
        d="M0 0l7-8 7 8 7-8 7 8 7-8 7 8"
        transform={`translate(${x - 18} ${random.between(24, 34)}) rotate(${random.between(-25, 25)})`}
        stroke={yellow}
        strokeWidth={4}
        fill="none"
      />
      <Path
        d="M0-9L9 7H-9Z"
        transform={`translate(${random.between(44, 56)} 52) rotate(${random.between(0, 90)})`}
        fill={yellow}
      />
      {range(15).map((index) => (
        <Circle
          key={index}
          cx={76 + (index % 5) * 5}
          cy={5 + Math.floor(index / 5) * 5}
          r={1.2}
          fill={accent}
        />
      ))}
    </>
  );
};

/** A low sun over a grid that runs to the horizon. */
const horizonGrid: Pattern = (random, { base, accent, extra }, id) => {
  const horizon = random.between(38, 44);
  const sun = random.between(34, 66);
  const radius = random.between(21, 25);
  const peaks = range(7).map((index): Point => [
    index * 17 - 2,
    horizon - (index % 2 === 0 ? 0 : random.between(5, 14)),
  ]);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}sun`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE14D" />
          <Stop offset="1" stopColor={base} />
        </LinearGradient>
      </Defs>
      <Rect width={100} height={100} fill={accent} />
      {range(14).map((index) => (
        <Circle
          key={index}
          cx={random.between(2, 98)}
          cy={random.between(2, horizon - 12)}
          r={random.pick([0.4, 0.7])}
          fill="#FFFFFF"
        />
      ))}
      <Circle cx={sun} cy={horizon - 8} r={radius} fill={`url(#${id}sun)`} />
      {range(5).map((index) => (
        <Rect
          key={index}
          x={0}
          y={horizon - 18 + index * 4.2}
          width={100}
          height={0.6 + index * 0.45}
          fill={accent}
        />
      ))}
      <Path
        d={polygon([...peaks, [100, horizon]])}
        fill="#0A1430"
        stroke={extra}
        strokeWidth={0.7}
      />
      <Rect y={horizon} width={100} height={100 - horizon} fill="#0A1430" />
      {range(17).map((index) => (
        <Line
          key={index}
          x1={sun + (index - 8) * 4}
          y1={horizon}
          x2={sun + (index - 8) * 34}
          y2={100}
          stroke={base}
          strokeWidth={0.7}
        />
      ))}
      {[0, 2, 5, 9.5, 16, 25, 37].map((drop) => (
        <Line
          key={drop}
          x1={0}
          y1={horizon + drop}
          x2={100}
          y2={horizon + drop}
          stroke={drop === 0 ? extra : base}
          strokeWidth={drop === 0 ? 1.1 : 0.7}
        />
      ))}
    </>
  );
};

const eighties: Pattern = (random, theme, id) =>
  random.pick([horizonGrid, memphis])(random, theme, id);

/** Torn paper over a photocopied dot screen. */
const torn: Pattern = (random, { accent, extra, ink }) => {
  const edge = (from: Point, to: Point): Point[] =>
    range(12).map((index) => {
      const at = index / 11;
      return [
        from[0] + (to[0] - from[0]) * at + random.between(-1.6, 1.6),
        from[1] + (to[1] - from[1]) * at + random.between(-1.6, 1.6),
      ];
    });
  const slant = random.between(-14, 14);
  const split = random.between(38, 60);
  const flip = random.pick([true, false]);
  return (
    <G transform={flip ? 'translate(100 0) scale(-1 1)' : undefined}>
      <Path
        d={polygon([[-2, -2], ...edge([split + slant, -2], [split - slant, 102]), [-2, 102]])}
        fill="#FFFFFF"
        transform="translate(2.2 0.6)"
      />
      <Path
        d={polygon([[-2, -2], ...edge([split + slant, -2], [split - slant, 102]), [-2, 102]])}
        fill={accent}
      />
      {range(7).flatMap((row) =>
        range(7).map((column) => (
          <Circle
            key={`${row}-${column}`}
            cx={split + 8 + column * 6.4 + (row % 2) * 3.2}
            cy={5 + row * 5.6}
            r={2.7 - row * 0.32}
            fill={ink}
          />
        )),
      )}
      <G transform={`rotate(${random.between(-16, 16)} ${split} 34)`}>
        <Path
          d={polygon([
            ...edge([split - 26, 24], [split + 24, 22]),
            ...edge([split + 26, 45], [split - 24, 47]),
          ])}
          fill={extra}
        />
        <Path
          d={random.pick([
            `M${split - 14} 29l11 11m0-11l-11 11M${split + 4} 29l11 11m0-11l-11 11`,
            `M${split - 16} 29v12m5-12v12m7-12v12m3-12v12m7-12v12m5-12v12m5-12v12`,
            `M${split - 17} 40l8-10 8 10 8-10 8 10`,
          ])}
          stroke={ink}
          strokeWidth={3.4}
          fill="none"
        />
      </G>
    </G>
  );
};

/** Polished chrome rings on brushed metal. */
const chrome: Pattern = (random, { base, accent, extra }, id) => {
  const tilt = random.between(-35, 35);
  const rings = random.pick([
    // A big one with company, a chain, or one that fills the sleeve.
    [
      { x: random.between(26, 42), y: random.between(24, 34), r: 21 },
      { x: random.between(60, 76), y: random.between(28, 40), r: 17 },
      { x: random.between(44, 60), y: random.between(6, 14), r: 11 },
    ],
    range(4).map((index) => ({ x: 11 + index * 26, y: 31 + (index % 2 ? 9 : -9), r: 15 - index })),
    [
      { x: random.between(38, 62), y: 32, r: 31 },
      { x: random.between(38, 62), y: 32, r: 12 },
    ],
  ]);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}metal`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={extra} />
          <Stop offset="0.45" stopColor={base} />
          <Stop offset="1" stopColor="#6F8CA3" />
        </LinearGradient>
        <LinearGradient id={`${id}chrome`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={extra} />
          <Stop offset="0.38" stopColor="#8FB0C8" />
          <Stop offset="0.5" stopColor="#0E2A40" />
          <Stop offset="0.56" stopColor="#E9F3FA" />
          <Stop offset="0.8" stopColor="#7FA3BD" />
          <Stop offset="1" stopColor={extra} />
        </LinearGradient>
      </Defs>
      <Rect width={100} height={100} fill={`url(#${id}metal)`} />
      {range(9).map((index) => (
        <Ellipse
          key={index}
          cx={50}
          cy={32}
          rx={18 + index * 9}
          ry={8 + index * 7}
          transform={`rotate(${tilt} 50 32)`}
          stroke={accent}
          strokeWidth={0.45}
          fill="none"
        />
      ))}
      {rings.map(({ x, y, r }) => (
        <G key={`${x}-${r}`} transform={`rotate(${tilt} ${x} ${y})`}>
          <Circle cx={x} cy={y} r={r} stroke={accent} strokeWidth={r * 0.5} fill="none" />
          <Circle
            cx={x}
            cy={y}
            r={r}
            stroke={`url(#${id}chrome)`}
            strokeWidth={r * 0.42}
            fill="none"
          />
        </G>
      ))}
    </>
  );
};

/** Flat bars with one clean gradient, like a paused equaliser. */
const bars: Pattern = (random, { base, accent, extra }, id) => {
  const count = random.pick([5, 6, 7]);
  const width = 100 / count;
  const sun = random.between(20, 80);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}bar`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={accent} />
          <Stop offset="0.75" stopColor={base} />
        </LinearGradient>
      </Defs>
      <Rect width={100} height={100} fill="#1C3FA0" />
      <Circle cx={sun} cy={random.between(16, 24)} r={12} fill={extra} />
      {range(count).map((index) => (
        <Rect
          key={index}
          x={index * width}
          y={random.between(6, 46)}
          width={width + 0.2}
          height={100}
          fill={`url(#${id}bar)`}
        />
      ))}
    </>
  );
};

/** A folded sheet of flat triangles, light on one side. */
const facets: Pattern = (random, { base, accent, extra }) => {
  const shades = [accent, base, '#1C3FA0', '#8FB2FF', '#FF9F86', extra];
  const corners = range(5).map((row) =>
    range(5).map((column): Point => {
      const inside = column > 0 && column < 4;
      return [
        column * 25 + (inside ? random.between(-7, 7) : 0),
        row * 18 + (row > 0 ? random.between(-5, 5) : 0),
      ];
    }),
  );
  return (
    <>
      <Rect width={100} height={100} fill="#1C3FA0" />
      {range(16).flatMap((index) => {
        const row = Math.floor(index / 4);
        const column = index % 4;
        const topLeft = corners[row]![column]!;
        const topRight = corners[row]![column + 1]!;
        const bottomLeft = corners[row + 1]![column]!;
        const bottomRight = corners[row + 1]![column + 1]!;
        return [
          <Path
            key={`${index}a`}
            d={polygon([topLeft, topRight, bottomLeft])}
            fill={random.pick(shades)}
          />,
          <Path
            key={`${index}b`}
            d={polygon([topRight, bottomRight, bottomLeft])}
            fill={random.pick(shades)}
          />,
        ];
      })}
    </>
  );
};

const tens: Pattern = (random, theme, id) => random.pick([bars, facets])(random, theme, id);

/** Soft, slightly odd blobs. */
const blobs: Pattern = (random, { accent, extra, ink }) => {
  const shape = (x: number, y: number, size: number) =>
    blob(
      range(7).map((index) =>
        polar([x, y], size * random.between(0.72, 1.32), index * (360 / 7) + random.between(-9, 9)),
      ),
    );
  const [first, second] = random.pick([
    [accent, extra],
    [extra, accent],
    [accent, ink],
  ]);
  const third = [accent, extra, ink].find((fill) => fill !== first && fill !== second);
  return (
    <>
      <Path
        d={shape(random.between(60, 84), random.between(8, 34), random.between(22, 32))}
        fill={first}
      />
      <Path
        d={shape(random.between(12, 36), random.between(30, 54), random.between(18, 28))}
        fill={second}
      />
      <Path
        d={shape(random.between(40, 60), random.between(20, 44), random.between(9, 16))}
        fill={third}
      />
      <Path
        d={shape(random.between(6, 24), random.between(4, 12), random.between(5, 9))}
        fill={first}
      />
      <Circle cx={random.between(66, 92)} cy={random.between(46, 56)} r={5.5} fill={second} />
    </>
  );
};

export const patterns: Record<Decade, Pattern> = {
  1950: atomic,
  1960: opArt,
  1970: sunburst,
  1980: eighties,
  1990: torn,
  2000: chrome,
  2010: tens,
  2020: blobs,
};
