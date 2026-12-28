import { everyoneAnswers, isTimelineMode } from '@multi-hits/game';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { colours, radii, space } from '../theme';
import {
  AppText,
  CountdownRing,
  hasReached,
  Icon,
  IconButton,
  PlayerBadge,
  Screen,
  TokenPips,
} from '../ui';
import { Tactile } from '../ui/Tactile';
import { type Game, listNames } from './game';
import { roundLabel, type Verdict } from './wording';

type Props = {
  game: Game;
  footer: ReactNode;
  children: ReactNode;
  /** Between the background and the content. */
  behind?: ReactNode;
};

/** The parts that every moment of a round has in common. */
export function Frame({ game, footer, children, behind }: Props) {
  const { view, banner, jukebox } = game;
  const short = useIsShort();
  return (
    <Screen
      // Starts at the top again for the answer.
      key={view.phase === 'revealed' ? 'answer' : 'question'}
      header={<Header game={game} />}
      footer={footer}
      behind={behind}
      style={[styles.content, short && styles.short, view.phase === 'revealed' && styles.answer]}
    >
      {(banner || jukebox) && (
        <View style={styles.messages}>
          {banner}
          {jukebox}
        </View>
      )}
      {children}
    </Screen>
  );
}

function Header({ game }: { game: Game }) {
  const { view, active, you, isYou, nameOf, deciderOf, identity, suspense } = game;
  const small = useWindowDimensions().width < 360;
  const isTimeline = isTimelineMode(view.settings.mode);
  // In Prove it the phone lies between the teams, and each half has its own score.
  const isShared = view.settings.mode === 'proveIt' && game.sharedDevice;
  const person = isShared ? undefined : isTimeline ? active : you;
  const seconds = view.settings.answerSeconds ?? 0;
  // The new score would give the answer away.
  const result = view.results.find(({ playerId }) => playerId === person?.id);
  const hidden = hasReached(suspense.step, 'score') ? 0 : (result?.points ?? 0);
  const score = (person?.score ?? 0) - hidden;
  const turnLabel = (id: string, name: string) => {
    if (view.teams.length === 0) return isYou(id) ? 'Your turn' : name;
    if (view.phase !== 'answering') return isYou(id) ? 'Your team' : name;
    const decider = deciderOf(id);
    return isYou(decider) ? 'Your turn' : `${nameOf(decider)} decides`;
  };

  return (
    <View style={styles.header}>
      {person && <PlayerBadge {...identity(person.id)} you={isYou(person.id)} />}
      <View style={styles.name}>
        {person && (
          <AppText variant="strong" numberOfLines={1}>
            {isTimeline ? turnLabel(person.id, person.name) : person.name}
          </AppText>
        )}
        <AppText
          variant={person ? 'small' : 'heading'}
          heading={false}
          tone={person ? 'muted' : 'default'}
          numberOfLines={1}
        >
          {roundLabel(view)}
        </AppText>
      </View>
      {isTimeline && person && <Tokens count={person.tokens} />}
      {!isTimeline && view.settings.mode !== 'tugOfWar' && person && (
        <View accessible accessibilityLabel={`${score} points`} style={styles.points}>
          <AppText variant="heading" heading={false}>
            {score}
          </AppText>
          {!small && (
            <AppText variant="small" tone="muted">
              pts
            </AppText>
          )}
        </View>
      )}
      {view.deadlineAt !== null && (
        <CountdownRing
          deadlineAt={view.deadlineAt}
          serverNow={view.serverNow}
          totalSeconds={view.phase === 'challenging' ? Math.max(15, seconds / 2) : seconds}
          size={small ? 46 : 54}
        />
      )}
      <IconButton icon="crown" label="Scores and more" variant="plain" onPress={game.openMenu} />
    </View>
  );
}

/** A long row of tokens would push the name away. */
function Tokens({ count }: { count: number }) {
  if (count <= 2) return <TokenPips count={count} />;
  return (
    <View accessible accessibilityLabel={`${count} tokens`} style={styles.points}>
      <TokenPips count={1} />
      <AppText variant="heading" heading={false}>
        {count}
      </AppText>
    </View>
  );
}

/** The verdict in poster lettering, and a line that explains it. */
export function Headline({ headline, detail, tone }: Omit<Verdict, 'celebrate'>) {
  return (
    <View style={styles.headline}>
      <AppText variant="display" tone={tone}>
        {headline}
      </AppText>
      <AppText>{detail}</AppText>
    </View>
  );
}

/** Phones on which every line counts. */
export const useIsShort = (): boolean => useWindowDimensions().height < 640;

/** Largest size for the record. Short phones keep what is below it in view. */
export function useStageSize(size: number): number {
  return useIsShort() ? 90 : size;
}

/** A short explanation above the buttons. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <AppText variant="small" tone="muted" align="center">
      {children}
    </AppText>
  );
}

/** Everybody who answers: people, or teams when one member decides. */
const answerers = ({ settings, players, teams }: Game['view']) =>
  everyoneAnswers(settings.mode) ? teams.flatMap(({ members }) => members) : players;

/** Who the game is waiting for, without a list of ten names. */
export function waitingLabel({ view, isYou }: Game): string {
  const waiting = answerers(view).filter(({ answered, online }) => !answered && online);
  if (waiting.length === 0) return 'Here comes the answer';
  if (waiting.length > 3) return `Waiting for ${waiting.length} players`;
  return `Waiting for ${listNames(waiting.map(({ id, name }) => (isYou(id) ? 'you' : name)))}`;
}

/** Who has answered already, small enough for twelve players. */
export function Progress({ game, title }: { game: Game; title: string }) {
  const { view, identity } = game;
  const people = answerers(view);
  const done = people.filter(({ answered }) => answered).length;
  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${people
        .map(({ name, answered }) => `${name} ${answered ? 'is ready' : 'is still thinking'}`)
        .join(', ')}`}
      style={styles.progress}
    >
      <AppText variant="strong">
        {title} · {done} of {people.length}
      </AppText>
      <View style={styles.badges}>
        {people.map(({ id, answered, online }) => (
          <View key={id} style={!answered && styles.thinking}>
            <PlayerBadge {...identity(id)} offline={!online} />
            {answered && (
              <View style={styles.check}>
                <Icon name="check" size={12} colour={colours.ink} />
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

export type OutcomeProps = {
  game: Game;
  playerId: string;
  detail: string;
  /** Something large in the middle, such as the guessed year. */
  answer?: ReactNode;
  gained?: string;
  tone?: 'good' | 'bad';
  total?: number;
  spoken: string;
};

/** How one player did this round. */
export function Outcome({
  game,
  playerId,
  detail,
  answer,
  gained,
  tone = 'good',
  total,
  spoken,
}: OutcomeProps) {
  const { identity, isYou } = game;
  const { name, colour } = identity(playerId);
  return (
    <View accessible accessibilityLabel={spoken} role="group" style={styles.outcome}>
      <PlayerBadge name={name} colour={colour} />
      <View style={styles.name}>
        <AppText variant="strong" numberOfLines={1}>
          {isYou(playerId) ? (playerId === game.team?.id ? 'Your team' : 'You') : name}
        </AppText>
        <AppText variant="small" tone="muted">
          {detail}
        </AppText>
      </View>
      {answer}
      {gained !== undefined && (
        <AppText variant="heading" heading={false} tone={tone}>
          {gained}
        </AppText>
      )}
      {total !== undefined && (
        <AppText variant="title" heading={false} align="right" style={styles.total}>
          {total}
        </AppText>
      )}
    </View>
  );
}

/** A player to tap: a tile that fills the grid, or a small one to fit in a row. */
export function PlayerTile({
  game,
  playerId,
  selected,
  small = false,
  disabled = false,
  onPress,
}: {
  game: Game;
  playerId: string;
  selected: boolean;
  small?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { identity, isYou } = game;
  const { name, colour } = identity(playerId);
  const text = isYou(playerId) ? 'You' : name;
  return (
    <Tactile
      accessibilityRole="radio"
      accessibilityLabel={isYou(playerId) ? `${name}, you` : name}
      aria-checked={selected}
      disabled={disabled}
      haptic="select"
      onPress={onPress}
      depth={4}
      edge={selected ? colours.paperEdge : '#0A0807'}
      style={!small && styles.tile}
      faceStyle={[styles.tileFace, small && styles.smallTile, selected && styles.tileSelected]}
    >
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <PlayerBadge name={name} colour={colour} size={small ? 's' : 'm'} />
      </View>
      <AppText variant="label" align="center" numberOfLines={1} tone={selected ? 'ink' : 'default'}>
        {text}
      </AppText>
    </Tactile>
  );
}

/** Calls `effect` once for every new key, also the first. */
export function useMoment(key: string, effect: () => void) {
  useEffect(() => {
    effect();
    // Only the moment itself counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

const styles = StyleSheet.create({
  content: { justifyContent: 'space-between', gap: space.m },
  short: { gap: space.xs, paddingBottom: space.xs },
  answer: { justifyContent: 'flex-start', gap: space.l },
  messages: { gap: space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 60 },
  name: { flex: 1, minWidth: 0 },
  points: { flexDirection: 'row', alignItems: 'baseline', gap: space.xxs },
  headline: { gap: space.xxs },
  progress: { gap: space.s },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  thinking: { opacity: 0.4 },
  check: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: radii.disc,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colours.good,
    borderWidth: 2,
    borderColor: colours.background,
  },
  outcome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 64,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colours.line,
  },
  total: { minWidth: 34 },
  tile: { flexBasis: '30%', flexGrow: 1, maxWidth: '50%' },
  tileFace: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.s,
    paddingHorizontal: space.xxs,
    borderRadius: radii.control,
    backgroundColor: colours.high,
  },
  smallTile: {
    flexDirection: 'row',
    minHeight: 48,
    paddingVertical: space.xs,
    paddingLeft: space.xs,
    paddingRight: space.s,
  },
  tileSelected: { backgroundColor: colours.paper },
});
