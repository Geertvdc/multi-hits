import { StyleSheet, View } from 'react-native';

import { decadeTheme, space } from '../theme';
import { AppText, Button, PlayerBadge, RecordStage, YearDial } from '../ui';
import { BidPanel } from './BidPanel';
import { Frame, Note, Outcome, useIsShort, useStageSize } from './Frame';
import { type Game, useLastMoment, useStatePer } from './game';
import { Reveal } from './Reveal';
import { bidLabel, distanceLabel } from './wording';
import { FIRST_YEAR } from './YearRound';

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function ProveRound({ game, onShowResults }: Props) {
  const { view } = game;
  if (view.phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  if (view.proving) return <Proof game={game} />;
  return game.sharedDevice ? <Table game={game} /> : <Bidding game={game} />;
}

/** One phone in the middle: each team has its own half, the right way up. */
function Table({ game }: { game: Game }) {
  const { send, playing } = game;
  const panel = (teamId: string, upsideDown: boolean) => (
    <BidPanel
      game={game}
      teamId={teamId}
      upsideDown={upsideDown}
      onBid={(years) => send({ type: 'bid', years })}
      onDoubt={() => send({ type: 'doubt' })}
    />
  );
  return (
    <Frame game={game} footer={undefined}>
      {panel('B', true)}
      <Stage game={game} playing={playing} size={150} />
      {panel('A', false)}
    </Frame>
  );
}

/** The record, with the last bid over it. */
function Stage({ game, playing, size }: { game: Game; playing: boolean; size: number }) {
  const { view, isYou, nameOf } = game;
  const { bid } = view;
  return (
    <RecordStage
      playing={playing}
      question={'How\nclose?'}
      claim={bid && bidLabel(bid.years)}
      claimedBy={
        bid ? (isYou(bid.playerId) ? 'You say' : `${nameOf(bid.playerId)} says`) : undefined
      }
      maxSize={size}
    />
  );
}

/** Your own phone, while the teams outbid each other. */
function Bidding({ game }: { game: Game }) {
  const { view, can, send, playing, team, nameOf, deciderOf } = game;
  const advising = can('suggest');
  const isUp = can('bid') || advising;
  const stage = useStageSize(isUp ? 210 : 300);
  const active = view.activePlayerId ?? '';

  return (
    <Frame
      game={game}
      footer={
        <Note>
          {can('bid')
            ? 'You decide this time. Lower is bolder.'
            : advising && team
              ? `${nameOf(team.captainId)} decides. Only your team sees what you suggest.`
              : `${nameOf(deciderOf(active))} is thinking of a bid for ${nameOf(active)}`}
        </Note>
      }
    >
      <Stage game={game} playing={playing} size={stage} />
      <Advice game={game} />
      {isUp && (
        <BidPanel
          game={game}
          teamId={active}
          advising={advising}
          onBid={(years) =>
            send(advising ? { type: 'suggest', answer: years } : { type: 'bid', years })
          }
          onDoubt={() => send(advising ? { type: 'suggest', answer: null } : { type: 'doubt' })}
        />
      )}
    </Frame>
  );
}

/** One team has to name the year. */
function Proof({ game }: { game: Game }) {
  const { view, can, send, paused, playing, sharedDevice, isYou, nameOf, deciderOf, team } = game;
  const [chosen, setYear] = useStatePer<number | null>(`${view.round}-${view.me}`, null);
  const guessing = can('guessYear');
  const advising = can('suggest');
  const short = useIsShort();
  const stage = useStageSize(guessing || advising ? 200 : 300);
  const prover = view.activePlayerId ?? '';
  const bid = bidLabel(view.bid?.years ?? 0);

  useLastMoment(view, () => {
    if (guessing && !paused && chosen !== null) send({ type: 'guessYear', year: chosen });
  });

  return (
    <Frame
      game={game}
      footer={
        <>
          <Note>
            {sharedDevice
              ? `${nameOf(prover)}, agree on a year. ${bid}, you said.`
              : guessing
                ? 'You decide this time. Your team can help.'
                : advising && team
                  ? `${nameOf(team.captainId)} decides. Only your team sees what you suggest.`
                  : `${nameOf(deciderOf(prover))} has to name the year`}
          </Note>
          {guessing && (
            <Button
              size="large"
              label={chosen === null ? 'Turn the dial' : `Lock in ${chosen}`}
              disabled={chosen === null || paused}
              onPress={() => chosen !== null && send({ type: 'guessYear', year: chosen })}
            />
          )}
          {advising && (
            <Button
              size="large"
              variant="secondary"
              label={chosen === null ? 'Turn the dial' : `Suggest ${chosen}`}
              disabled={chosen === null || paused}
              onPress={() => chosen !== null && send({ type: 'suggest', answer: chosen })}
            />
          )}
          {can('reveal') && !guessing && (
            <Button
              variant="secondary"
              label="Reveal now"
              disabled={paused}
              onPress={() => send({ type: 'reveal' })}
            />
          )}
        </>
      }
    >
      <RecordStage
        playing={playing}
        question={'Prove\nit!'}
        claim={guessing || advising ? null : bid}
        claimedBy={isYou(prover) ? 'You said' : `${nameOf(prover)} said`}
        maxSize={stage}
      />
      {(guessing || advising) && (
        <>
          <AppText variant="heading" heading={false} tone="signal">
            {isYou(prover) ? 'You' : nameOf(prover)} said: {bid.toLowerCase()}
          </AppText>
          <Advice game={game} />
          <YearDial
            value={chosen ?? FIRST_YEAR}
            untouched={chosen === null}
            low={short}
            onChange={setYear}
            disabled={paused}
          />
        </>
      )}
    </Frame>
  );
}

/** What teammates would do, for the one who decides. */
function Advice({ game }: { game: Game }) {
  const { view, advice, identity, isYou, nameOf } = game;
  if (advice.length === 0) return null;
  const say = (answer: number | null) =>
    answer === null ? '“Prove it!”' : view.proving ? String(answer) : bidLabel(answer);
  return (
    <View style={styles.advice}>
      {advice.map(({ playerId, answer }) => (
        <View key={playerId} style={styles.said}>
          <PlayerBadge {...identity(playerId)} size="s" />
          <AppText variant="strong">
            {isYou(playerId) ? 'You' : nameOf(playerId)}: {say(answer)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function Answer({ game, onShowResults }: Props) {
  const { view, isYou, nameOf, player } = game;
  const { bid, results } = view;
  const year = view.song!.year;
  // Whoever made the bid comes first.
  const order = [...results].sort(
    (a, b) => Number(b.playerId === bid?.playerId) - Number(a.playerId === bid?.playerId),
  );
  return (
    <Reveal game={game} onShowResults={onShowResults}>
      <View>
        {bid &&
          order.map(({ playerId, answer, points }) => {
            const isProver = playerId === bid.playerId;
            const total = player(playerId)?.score ?? 0;
            const detail = isProver
              ? `Said ${bidLabel(bid.years).toLowerCase()}. ${distanceLabel(answer, year)}`
              : 'Said “Prove it!”';
            return (
              <Outcome
                key={playerId}
                game={game}
                playerId={playerId}
                detail={detail}
                answer={
                  typeof answer === 'number' && (
                    <AppText
                      variant="heading"
                      heading={false}
                      style={{ color: decadeTheme(answer).onDark }}
                    >
                      {answer}
                    </AppText>
                  )
                }
                gained={points > 0 ? `+${points}` : undefined}
                total={total}
                spoken={`${isYou(playerId) ? 'Your team' : nameOf(playerId)}: ${detail}, ${points} points, ${total} in total`}
              />
            );
          })}
      </View>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  advice: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  said: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
