import { View } from 'react-native';

import { decadeTheme } from '../theme';
import { AppText, Button, RecordStage, YearDial } from '../ui';
import { Frame, Note, Outcome, Progress, useIsShort, useStageSize, waitingLabel } from './Frame';
import { type Game, useLastMoment, useStatePer } from './game';
import { Reveal } from './Reveal';
import { byDistance, distanceLabel } from './wording';

/** In the middle of the crate, so the dial gives no hint. */
const FIRST_YEAR = 1988;

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function YearRound({ game, onShowResults }: Props) {
  if (game.view.phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  return <Question game={game} />;
}

function Question({ game }: { game: Game }) {
  const { view, can, send, paused, playing } = game;
  const [chosen, setYear] = useStatePer<number | null>(`${view.round}-${view.you}`, null);
  const year = chosen ?? FIRST_YEAR;
  const stage = useStageSize(can('guessYear') ? 230 : 300);
  const guessing = can('guessYear');

  const short = useIsShort();

  // When the time is up, the year on the dial counts, if somebody put it there.
  useLastMoment(view, () => {
    if (guessing && !paused && chosen !== null) send({ type: 'guessYear', year: chosen });
  });

  const footer = guessing ? (
    <Button
      size="large"
      label={chosen === null ? 'Turn the dial' : `Lock in ${chosen}`}
      disabled={chosen === null || paused}
      onPress={() => chosen !== null && send({ type: 'guessYear', year: chosen })}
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
        <YearDial
          value={year}
          untouched={chosen === null}
          low={short}
          onChange={setYear}
          disabled={paused}
        />
      ) : (
        <Progress game={game} title="Guesses" />
      )}
    </Frame>
  );
}

function Answer({ game, onShowResults }: Props) {
  const { view, isYou, nameOf, player } = game;
  const year = view.song!.year;

  return (
    <Reveal game={game} onShowResults={onShowResults}>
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
