import { useEffect, useEffectEvent } from 'react';
import { View } from 'react-native';

import { decadeTheme } from '../theme';
import { AppText, Button, RecordStage, YearDial } from '../ui';
import { Frame, Note, Outcome, Progress, useStageSize, waitingLabel } from './Frame';
import { type Game, useStatePer } from './game';
import { Reveal } from './Reveal';
import { byDistance, distanceLabel, yearVerdict } from './wording';

/** In the middle of the crate, so the dial gives no hint. */
const FIRST_YEAR = 1988;
/** Milliseconds for a guess to reach the server in time. */
const HEAD_START = 700;

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function YearRound({ game, onShowResults }: Props) {
  if (game.view.phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  return <Question game={game} />;
}

function Question({ game }: { game: Game }) {
  const { view, can, send, paused, playing, sharedDevice } = game;
  const [chosen, setYear] = useStatePer<number | null>(`${view.round}-${view.you}`, null);
  const year = chosen ?? FIRST_YEAR;
  const stage = useStageSize(can('guessYear') ? 230 : 300);
  const guessing = can('guessYear');

  // When the time is up, the year on the dial counts. The server is strict, so be just ahead of it.
  // A shared phone waits for the guess, because the next player can only start after it.
  const { deadlineAt, serverNow } = view;
  const lockIn = useEffectEvent(() => {
    if (guessing && !paused && (sharedDevice || chosen !== null)) send({ type: 'guessYear', year });
  });
  useEffect(() => {
    if (deadlineAt === null) return;
    const timer = setTimeout(lockIn, deadlineAt - serverNow - (sharedDevice ? 0 : HEAD_START));
    return () => clearTimeout(timer);
  }, [deadlineAt, serverNow, sharedDevice]);

  const footer = guessing ? (
    <Button
      size="large"
      label={`Lock in ${year}`}
      disabled={paused}
      onPress={() => send({ type: 'guessYear', year })}
    />
  ) : (
    <>
      <Note>{waitingLabel(game)}</Note>
      {can('reveal') && (
        <Button
          variant="secondary"
          label="Reveal now"
          disabled={paused}
          onPress={() => send({ type: 'reveal' })}
        />
      )}
    </>
  );

  return (
    <Frame game={game} footer={footer}>
      <RecordStage
        playing={playing}
        question={'Which\nyear?'}
        claim={typeof view.yourAnswer === 'number' ? `You said ${view.yourAnswer}` : null}
        maxSize={stage}
      />
      {guessing ? (
        <YearDial value={year} onChange={setYear} disabled={paused} />
      ) : (
        <Progress game={game} title="Guesses" />
      )}
    </Frame>
  );
}

function Answer({ game, onShowResults }: Props) {
  const { view, isYou, nameOf, player } = game;
  const year = view.song!.year;
  const { detail } = yearVerdict(game);

  return (
    <Reveal
      game={game}
      onShowResults={onShowResults}
      headline={
        <View>
          <AppText variant="hero" style={{ color: decadeTheme(year).onDark }}>
            {year}
          </AppText>
          <AppText variant="strong">{detail}</AppText>
        </View>
      }
    >
      <View>
        {byDistance(view.results, year).map(({ playerId, answer, points }) => {
          const total = player(playerId)?.score ?? 0;
          const distance = distanceLabel(answer, year);
          return (
            <Outcome
              key={playerId}
              game={game}
              playerId={playerId}
              detail={distance}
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
              spoken={`${isYou(playerId) ? 'You' : nameOf(playerId)}: ${
                answer === null ? '' : `${answer}, `
              }${distance}, ${points} points, ${total} in total`}
            />
          );
        })}
      </View>
    </Reveal>
  );
}
