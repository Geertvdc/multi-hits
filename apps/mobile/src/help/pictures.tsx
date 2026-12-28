import { ROPE_STEPS, TEAM_NAMES } from '@multi-hits/game';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colours, decadeThemes, radii, space, teamColours, type Decade } from '../theme';
import { AppText, Icon, PlayerBadge, Rope, Sleeve, TokenPips, Vinyl } from '../ui';

/** Pictures say nothing new, so screen readers skip them and read the text of the card. */
function Panel({ decade, children }: { decade: Decade; children: ReactNode }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.panel, { backgroundColor: decadeThemes[decade].base }]}
    >
      {children}
    </View>
  );
}

const Tilted = ({ by, children }: { by: number; children: ReactNode }) => (
  <View style={{ transform: [{ rotate: `${by}deg` }] }}>{children}</View>
);

export const RecordPicture = () => (
  <Panel decade={1970}>
    <Vinyl playing size={250} style={styles.big} />
  </Panel>
);

export const GapPicture = () => (
  <Panel decade={1950}>
    <Sleeve year={1977} seed="a" size={84} />
    <Tilted by={-7}>
      <View style={styles.raised}>
        <Sleeve faceDown size={96} />
      </View>
    </Tilted>
    <Sleeve year={1991} seed="d" size={84} />
  </Panel>
);

export const BettingPicture = () => (
  <Panel decade={1980}>
    <PlayerBadge name="Bram" colour="sky" size="l" />
    <View style={styles.tokens}>
      <TokenPips count={1} max={1} size={48} />
    </View>
    <Icon name="forward" size={30} colour={colours.ink} />
    <Tilted by={6}>
      <Sleeve faceDown size={96} />
    </Tilted>
  </Panel>
);

export const YearPicture = () => (
  <Panel decade={2010}>
    <View style={styles.dial}>
      <AppText variant="hero" heading={false} maxFontSizeMultiplier={1}>
        1984
      </AppText>
      <View style={styles.ticks}>
        {Array.from({ length: 21 }, (_, index) => (
          <View
            key={index}
            style={[styles.tick, index % 5 === 0 && styles.decade, index === 10 && styles.needle]}
          />
        ))}
      </View>
    </View>
  </Panel>
);

const POINTS = [
  { points: 5, off: 'exact' },
  { points: 3, off: '1 off' },
  { points: 2, off: '2–3 off' },
  { points: 1, off: '4–5 off' },
] as const;

export const PointsPicture = () => (
  <Panel decade={1990}>
    <View style={styles.bars}>
      {POINTS.map(({ points, off }) => (
        <View key={points} style={styles.bar}>
          <View style={[styles.column, { height: 34 + points * 18 }]}>
            <AppText variant="heading" heading={false} maxFontSizeMultiplier={1}>
              {points}
            </AppText>
          </View>
          <AppText variant="small" tone="ink" maxFontSizeMultiplier={1}>
            {off}
          </AppText>
        </View>
      ))}
    </View>
  </Panel>
);

export const PickingPicture = () => (
  <Panel decade={2020}>
    {([1967, 1985, 2004] as const).map((year, index) => (
      <Tilted key={year} by={[-6, 3, -3][index]!}>
        <Sleeve year={year} seed="k" size={88} />
        <View style={styles.picked}>
          <Icon name="check" size={16} colour={colours.ink} />
        </View>
      </Tilted>
    ))}
  </Panel>
);

export const WhosePicture = () => (
  <Panel decade={1960}>
    <PlayerBadge name="Anna" colour="amber" size="l" />
    <Vinyl playing tonearm={false} size={124} />
    <PlayerBadge name="Kim Li" colour="mint" size="l" />
  </Panel>
);

export const OwnerScorePicture = () => (
  <Panel decade={2000}>
    {(
      [
        { name: 'Anna', colour: 'coral', right: true },
        { name: 'Bram', colour: 'sky', right: false },
        { name: 'Kim Li', colour: 'lime', right: true },
      ] as const
    ).map(({ name, colour, right }) => (
      <View key={name} style={styles.guess}>
        <PlayerBadge name={name} colour={colour} size="l" />
        <View style={[styles.score, right && styles.right]}>
          <AppText
            variant="heading"
            heading={false}
            tone={right ? 'ink' : 'default'}
            maxFontSizeMultiplier={1}
          >
            {right ? '+2' : '0'}
          </AppText>
        </View>
      </View>
    ))}
  </Panel>
);

export const TeamsPicture = () => (
  <Panel decade={1970}>
    <PlayerBadge name="A-side" colour={teamColours.A} size="l" />
    <Vinyl playing tonearm={false} size={124} />
    <PlayerBadge name="B-side" colour={teamColours.B} size="l" />
  </Panel>
);

export const RopePicture = () => (
  <Panel decade={1980}>
    <View style={styles.rope}>
      <Rope lead={2} steps={ROPE_STEPS} names={TEAM_NAMES} />
    </View>
  </Panel>
);

const Shout = ({ team, text }: { team: 'A' | 'B'; text: string }) => (
  <View style={styles.shout}>
    <PlayerBadge name={TEAM_NAMES[team]} colour={teamColours[team]} />
    <AppText variant="heading" heading={false} maxFontSizeMultiplier={1}>
      {text}
    </AppText>
  </View>
);

export const BidPicture = () => (
  <Panel decade={1960}>
    <View style={styles.shouts}>
      <Shout team="A" text="Within 5 years" />
      <Shout team="B" text="Within 3!" />
    </View>
  </Panel>
);

export const ProofPicture = () => (
  <Panel decade={2000}>
    <Shout team="A" text="Prove it!" />
    <Sleeve year={1984} seed="p" size={96} />
  </Panel>
);

/** Two teammates point at one gap, a third at another. */
export const AdvicePicture = () => (
  <Panel decade={2010}>
    <Sleeve year={1977} seed="a" size={84} />
    <View style={styles.advice}>
      <PlayerBadge name="Anna" colour="amber" />
      <PlayerBadge name="Kim Li" colour="mint" />
    </View>
    <Sleeve year={1991} seed="d" size={84} />
    <PlayerBadge name="Bram" colour="pink" />
  </Panel>
);

const styles = StyleSheet.create({
  advice: { gap: space.xs },
  shouts: { gap: space.s },
  shout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingVertical: space.xs,
    paddingLeft: space.xs,
    paddingRight: space.m,
    borderRadius: radii.control,
    backgroundColor: colours.background,
  },
  rope: {
    width: 290,
    padding: space.s,
    borderRadius: radii.control,
    backgroundColor: colours.background,
  },
  panel: {
    height: 172,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.m,
    overflow: 'hidden',
    borderTopLeftRadius: radii.control,
    borderTopRightRadius: radii.control,
  },
  big: { marginTop: 110 },
  raised: { marginBottom: 26 },
  tokens: {
    padding: space.xs,
    borderRadius: radii.disc,
    backgroundColor: colours.background,
  },
  dial: {
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    borderRadius: radii.control,
    backgroundColor: colours.background,
  },
  ticks: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  tick: { width: 2, height: 12, backgroundColor: colours.control },
  decade: { height: 20 },
  needle: { width: 4, height: 28, backgroundColor: colours.signal },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  bar: { alignItems: 'center', gap: space.xxs },
  column: {
    width: 58,
    alignItems: 'center',
    paddingTop: space.xs,
    borderRadius: radii.sleeve,
    backgroundColor: colours.background,
  },
  picked: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.disc,
    backgroundColor: colours.signal,
  },
  guess: { alignItems: 'center', gap: space.xs },
  score: {
    minWidth: 52,
    alignItems: 'center',
    paddingVertical: space.xxs,
    borderRadius: radii.control,
    backgroundColor: colours.background,
  },
  right: { backgroundColor: colours.signal },
});
