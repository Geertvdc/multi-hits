/** Warm near-black room, cream paper and one signal yellow. Decades bring the rest of the colour. */
export const colours = {
  background: '#14110F',
  /** One step above the background, for rows, fields and wells. */
  raised: '#231E1A',
  /** Pressed or strongest dark surface. */
  high: '#352D27',
  line: '#4A4038',
  /** Borders that show where a control is. At least 3:1 on the background. */
  control: '#85776A',
  text: '#F8EEDF',
  textMuted: '#BDAE9D',
  paper: '#F8EEDF',
  paperEdge: '#A99A86',
  /** Text on paper, signal, good, warning and bad. */
  ink: '#14110F',
  signal: '#FFD23F',
  signalEdge: '#A87B00',
  good: '#5FD98B',
  warning: '#FFB02E',
  bad: '#FF7563',
  badEdge: '#9E2F22',
  scrim: 'rgba(8, 6, 5, 0.78)',
} as const;

/** Text and background pairs used by the components. A test checks that each is readable. */
export const textPairs: readonly (readonly [text: string, background: string])[] = [
  [colours.text, colours.background],
  [colours.text, colours.raised],
  [colours.text, colours.high],
  [colours.textMuted, colours.background],
  [colours.textMuted, colours.raised],
  [colours.textMuted, colours.high],
  [colours.signal, colours.background],
  [colours.signal, colours.raised],
  [colours.good, colours.background],
  [colours.good, colours.raised],
  [colours.bad, colours.background],
  [colours.bad, colours.raised],
  [colours.ink, colours.paper],
  [colours.ink, colours.signal],
  [colours.ink, colours.good],
  [colours.ink, colours.warning],
  [colours.ink, colours.bad],
];
