import { MAX_TOKENS } from '@multi-hits/game';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CONTENT_WIDTH, space } from '../theme';
import {
  AppText,
  Button,
  Entrance,
  gapLabel,
  hasReached,
  PlayerBadge,
  RecordStage,
  Segmented,
  Timeline,
  type TimelineMarker,
} from '../ui';
import {
  Frame,
  Note,
  Outcome,
  PlayerTile,
  Progress,
  useIsShort,
  useStageSize,
  waitingLabel,
} from './Frame';
import { type Game, listNames, lowerFirst, useLastMoment, useStatePer } from './game';
import { Nameplate } from './Nameplate';
import { NoBetAdvice } from './TeamAdvice';
import { Reveal } from './Reveal';
import { timelineVerdict, yearsBeforeReveal } from './wording';

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function TimelineRound({ game, onShowResults }: Props) {
  const { phase } = game.view;
  if (!game.active && phase !== 'revealed') return null;
  if (phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  // The first two moments share a component, so the record keeps turning.
  return <Question game={game} />;
}

const costOf = (tokens: number) =>
  tokens === 1 ? 'your last token' : `1 of your ${tokens} tokens`;

function Question({ game }: { game: Game }) {
  const { view, can, isYou, nameOf, whose, identity, paused, send, sendAs, sharedDevice, playing } =
    game;
  const { team, advice, deciderOf } = game;
  const active = game.active!;
  const isBetting = view.phase === 'challenging';
  const moment = `${view.round}-${view.phase}`;
  const [slot, setSlot] = useStatePer<number | null>(moment, null);
  const [bettorId, setBettorId] = useStatePer<string | null>(moment, null);
  const stage = useStageSize(isBetting ? 210 : 300);
  const short = useIsShort();
  const sideButton = useWindowDimensions().width < 360 ? 'medium' : 'large';
  const [shelf, setShelf] = useState<'theirs' | 'mine'>('theirs');

  const years = active.timeline.map(({ year }) => year);
  const placing = can('place');
  const betting = can('challenge');
  /** A teammate decides; from here you only show what you would do. */
  const suggesting = can('suggest');
  const ownAdvice = suggesting ? advice.find(({ playerId }) => isYou(playerId)) : undefined;
  /** On a shared phone the others call out, and whoever holds the phone taps for them. */
  const callingOut = isBetting && sharedDevice && sendAs !== undefined;
  const bettors = callingOut ? view.players.filter(({ answered }) => !answered) : [];
  const bettor = bettors.find(({ id }) => id === bettorId);

  // `openSlots` is about the viewer. Whoever holds the phone placed the song and cannot bet, so for
  // the others we show the gaps that are still free.
  const taken = [view.placement, ...view.challenges.map((challenge) => challenge.slot)];
  const openSlots = paused
    ? []
    : bettor
      ? Array.from({ length: years.length + 1 }, (_, index) => index).filter(
          (index) => !taken.includes(index),
        )
      : view.openSlots;
  const wanted = slot ?? ownAdvice?.answer ?? null;
  const chosen = wanted !== null && openSlots.includes(wanted) ? wanted : null;
  const claim = chosen === null ? null : gapLabel(years, chosen);
  const placed = view.placement === null ? null : gapLabel(years, view.placement);

  const suggestions: TimelineMarker[] = advice.flatMap(({ playerId, answer }) =>
    answer === null || playerId === ownAdvice?.playerId
      ? []
      : [{ ...identity(playerId), slot: answer, kind: 'suggestion' as const }],
  );
  const bets: TimelineMarker[] = isBetting
    ? [
        ...(view.placement === null
          ? []
          : [{ ...identity(active.id), slot: view.placement, kind: 'placement' as const }]),
        ...view.challenges.map((bet) => ({
          ...identity(bet.playerId),
          slot: bet.slot,
          kind: 'challenge' as const,
        })),
      ]
    : [];

  const markers = [...bets, ...suggestions];

  /** Whoever is betting on this screen. */
  const better = betting ? game.you : bettor;
  const claimedBy = !isBetting
    ? undefined
    : claim === null
      ? isYou(active.id)
        ? 'You say'
        : `${active.name} says`
      : better && !isYou(better.id)
        ? `${better.name} says`
        : 'You say';

  // A gap that was chosen but not confirmed still counts when the time is up. A bet does not: it
  // costs a token, so only the player spends it.
  useLastMoment(view, () => {
    if (placing && chosen !== null && !paused) send({ type: 'place', slot: chosen });
  });

  const canLookAtOwn =
    !sharedDevice &&
    !placing &&
    !betting &&
    !suggesting &&
    game.you !== undefined &&
    !isYou(active.id);
  const showsOwn = canLookAtOwn && shelf === 'mine';
  const suggest = (answer: number | null) => {
    setSlot(answer);
    send({ type: 'suggest', answer });
  };
  const pick = suggesting
    ? suggest
    : placing || betting || bettor !== undefined
      ? setSlot
      : undefined;

  const question = placing
    ? 'Where\ndoes\nit go?'
    : isBetting
      ? 'Right\nor\nwrong?'
      : 'What\ndo you\nthink?';

  const revealNow = can('reveal') && (
    <Button
      size={callingOut ? 'large' : 'medium'}
      variant={callingOut ? 'primary' : 'secondary'}
      label={callingOut ? 'Reveal the answer' : 'Reveal now'}
      disabled={paused}
      onPress={() => send({ type: 'reveal' })}
    />
  );

  let footer;
  if (placing) {
    footer = (
      <Button
        size="large"
        label={claim === null ? 'Pick a gap' : 'Place it here'}
        accessibilityHint={claim ?? undefined}
        disabled={chosen === null || paused}
        onPress={() => chosen !== null && send({ type: 'place', slot: chosen })}
      />
    );
  } else if (betting) {
    footer = (
      <>
        <Note>
          {chosen === null
            ? `Does it go elsewhere? Tap another gap to bet ${costOf(game.you!.tokens)}.`
            : `This costs ${costOf(game.you!.tokens)}. If you are right, the record is yours.`}
        </Note>
        <View style={styles.buttons}>
          <Button
            style={styles.flex}
            size={sideButton}
            variant="secondary"
            label="Pass"
            accessibilityHint="You leave it at this and keep your tokens"
            disabled={paused}
            onPress={() => send({ type: 'pass' })}
          />
          <Button
            style={styles.wide}
            size="large"
            label="Bet 1 token"
            accessibilityHint={claim ?? 'Pick a gap first'}
            disabled={chosen === null || paused}
            onPress={() => chosen !== null && send({ type: 'challenge', slot: chosen })}
          />
        </View>
      </>
    );
  } else if (suggesting) {
    const decider = nameOf(team!.captainId);
    footer = (
      <>
        <Note>
          {isBetting
            ? `${decider} decides if your team bets 1 token. Tap another gap to help.`
            : `${decider} decides. Tap the gap you would choose. Only your team sees it.`}
        </Note>
        {isBetting && (
          <Button
            variant="secondary"
            label="I wouldn’t bet"
            accessibilityHint={`Tells ${decider}`}
            disabled={paused || (slot === null && ownAdvice?.answer === null)}
            onPress={() => suggest(null)}
          />
        )}
        {revealNow}
      </>
    );
  } else if (bettor) {
    footer = (
      <View style={styles.buttons}>
        <Button
          style={styles.flex}
          size={sideButton}
          variant="secondary"
          label="Back"
          accessibilityHint="Makes no bet"
          onPress={() => setBettorId(null)}
        />
        <Button
          style={styles.wide}
          size="large"
          label={chosen === null ? 'Pick a gap' : 'Bet 1 token'}
          accessibilityHint={claim === null ? undefined : `${bettor.name}, ${claim}`}
          disabled={chosen === null || paused}
          onPress={() => {
            if (chosen === null) return;
            sendAs?.(bettor.id, { type: 'challenge', slot: chosen });
            setBettorId(null);
          }}
        />
      </View>
    );
  } else if (callingOut) {
    footer = revealNow;
  } else {
    footer = (
      <>
        <Note>
          {isBetting
            ? waitingLabel(game)
            : `${nameOf(deciderOf(active.id))} is looking for the right gap`}
        </Note>
        {revealNow}
      </>
    );
  }

  return (
    <Frame game={game} footer={footer}>
      <RecordStage
        playing={playing}
        question={question}
        claim={claim ?? placed}
        claimedBy={claimedBy}
        maxSize={stage}
      />

      {isBetting && placed !== null && (
        <View style={styles.group}>
          {/* The poster already says it, until somebody picks another gap. */}
          {claim !== null && !short && (
            <View style={styles.claim}>
              <PlayerBadge {...identity(active.id)} size="s" />
              <AppText variant="strong" style={styles.flex}>
                {isYou(active.id) ? 'You say' : `${active.name} says`} {lowerFirst(placed)}.
              </AppText>
            </View>
          )}
          {bettors.length > 0 && (
            <>
              <AppText variant="small" tone="muted">
                {bettor
                  ? `${bettor.name}, tap another gap. The bet costs ${costOf(bettor.tokens)}. If you are right, you win the record.`
                  : team
                    ? `Does ${listNames(bettors.map(({ name }) => name))} disagree? Tap it to bet 1 token.`
                    : 'Does anyone disagree? Tap your name to bet 1 token.'}
              </AppText>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Who bets?"
                style={styles.tiles}
              >
                {(bettor ? [bettor] : bettors).map(({ id }) => (
                  <PlayerTile
                    key={id}
                    game={game}
                    playerId={id}
                    small
                    selected={id === bettor?.id}
                    disabled={paused}
                    onPress={() => setBettorId(id === bettor?.id ? null : id)}
                  />
                ))}
              </View>
            </>
          )}
        </View>
      )}

      {isBetting && !callingOut && !betting && view.players.length > 2 && (
        <Progress game={game} title="Ready" />
      )}

      <View style={styles.group}>
        {isBetting && <NoBetAdvice game={game} />}
        {canLookAtOwn && (
          <Segmented
            label="Whose records to show"
            value={shelf}
            options={[
              { value: 'theirs', label: whose(active.id) },
              { value: 'mine', label: 'Yours' },
            ]}
            onChange={setShelf}
          />
        )}
        {showsOwn ? (
          <Timeline key="mine" label="Your records" songs={game.you!.timeline} />
        ) : (
          <Timeline
            key="theirs"
            label={`${whose(active.id)} records`}
            songs={active.timeline}
            openSlots={openSlots}
            selectedSlot={chosen}
            selectedBy={
              suggesting && view.me !== null ? identity(view.me) : better && identity(better.id)
            }
            onSelectSlot={pick}
            markers={markers}
          />
        )}
      </View>
    </Frame>
  );
}

function Answer({ game, onShowResults }: Props) {
  const { view, can, send, paused, isYou, nameOf, whose, player } = game;
  const winner = player(view.songWinnerId);
  const shelfOf = winner ?? game.active;
  const stolen = winner !== undefined && winner.id !== view.activePlayerId;
  const years = yearsBeforeReveal(game);
  const bets = view.results.filter(({ playerId }) => playerId !== view.activePlayerId);
  const hasRoom = game.active !== undefined && game.active.tokens < MAX_TOKENS;

  const bonus = view.bonusAwarded ? (
    <Note>
      {isYou(view.activePlayerId) ? 'You earned' : `${nameOf(view.activePlayerId)} earned`} a token
      for the artist and title
    </Note>
  ) : (
    can('awardBonus') &&
    hasRoom && (
      <Button
        variant="secondary"
        icon="plus"
        label={`${nameOf(view.activePlayerId)} named it: +1 token`}
        accessibilityHint="For the artist and the title"
        disabled={paused}
        onPress={() => send({ type: 'awardBonus' })}
      />
    )
  );

  return (
    <Reveal
      game={game}
      onShowResults={onShowResults}
      extra={bonus}
      headline={stolen ? <Theft game={game} thiefId={winner.id} /> : undefined}
    >
      {bets.length > 0 && (
        <View>
          {bets.map(({ playerId, answer, correct }) => {
            const place = typeof answer === 'number' ? gapLabel(years, answer) : 'No bet';
            const won = playerId === view.songWinnerId;
            return (
              <Outcome
                key={playerId}
                game={game}
                playerId={playerId}
                detail={`Bet on ${lowerFirst(place)}`}
                gained={won ? 'Wins it' : '−1 token'}
                tone={won ? 'good' : 'bad'}
                spoken={`${isYou(playerId) ? 'You' : nameOf(playerId)} bet on ${lowerFirst(place)}. ${
                  won
                    ? 'Wins the record.'
                    : `${correct ? 'Also right, but too late. ' : ''}Loses 1 token.`
                }`}
              />
            );
          })}
        </View>
      )}
      {shelfOf && (
        <Timeline
          label={`${whose(shelfOf.id)} records`}
          songs={shelfOf.timeline}
          highlightId={winner ? view.song?.id : undefined}
        />
      )}
    </Reveal>
  );
}

/** The thief's strip, pulled across the screen. */
function Theft({ game, thiefId }: { game: Game; thiefId: string }) {
  const { headline, detail } = timelineVerdict(game);
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * space.l, CONTENT_WIDTH);
  // Poster letters are about 0.64 as wide as they are high.
  const fitting = (text: string) => width / (text.length * 0.64);
  const oneLine = fitting(headline);
  const split = headline.lastIndexOf(' ', headline.lastIndexOf(' ') - 1);
  const lines = oneLine >= 30 ? [headline] : [headline.slice(0, split), headline.slice(split + 1)];
  return (
    <View>
      <Entrance shown={hasReached(game.suspense.step, 'verdict')} way="side">
        <Nameplate
          slim
          lines={lines}
          colour={game.identity(thiefId).colour}
          fontSize={Math.min(52, ...lines.map(fitting))}
        />
      </Entrance>
      <AppText variant="strong">{detail}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wide: { flex: 2 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  group: { gap: space.s },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  claim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
});
