import { ROPE_STEPS } from '@multi-hits/game';
import { StyleSheet, View } from 'react-native';

import { decadeTheme, space } from '../theme';
import { AppText, Button, hasReached, RecordStage, Rope, YearDial } from '../ui';
import { Frame, Note, Outcome, Progress, useIsShort, useStageSize, waitingLabel } from './Frame';
import { type Game, upperFirst, useLastMoment, useStatePer } from './game';
import { Reveal } from './Reveal';
import { byDistance, distanceLabel, stepsLabel } from './wording';

/** In the middle of the crate, so the dial gives no hint. */
export const FIRST_YEAR = 1988;

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function YearRound({ game, onShowResults }: Props) {
  if (game.view.phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  return <Question game={game} />;
}

const isTug = ({ view }: Game) => view.settings.mode === 'tugOfWar';

/** Where the rope is, or was before the last pull. */
function TeamRope({ game, before = false }: { game: Game; before?: boolean }) {
  const { view, nameOf } = game;
  const stepsOf = (id: string) => {
    const score = game.player(id)?.score ?? 0;
    const pulled = view.results.find(({ playerId }) => playerId === id)?.points ?? 0;
    return before ? score - pulled : score;
  };
  return (
    <Rope
      lead={stepsOf('A') - stepsOf('B')}
      steps={ROPE_STEPS}
      names={{ A: nameOf('A'), B: nameOf('B') }}
    />
  );
}

function Question({ game }: { game: Game }) {
  const { view, can, send, paused, playing } = game;
  const [chosen, setYear] = useStatePer<number | null>(`${view.round}-${view.you}`, null);
  const year = chosen ?? FIRST_YEAR;
  const stage = useStageSize(can('guessYear') ? (isTug(game) ? 180 : 230) : 300);
  const guessing = can('guessYear');

  const short = useIsShort();

  // When the time is up, the year on the dial counts, if somebody put it there.
  useLastMoment(view, () => {
    if (guessing && !paused && chosen !== null) send({ type: 'guessYear', year: chosen });
  });

  const footer = guessing ? (
    <>
      {isTug(game) && !game.sharedDevice && !short && (
        <Note>The average of your team counts, so talk to each other.</Note>
      )}
      <Button
        size="large"
        label={chosen === null ? 'Turn the dial' : `Lock in ${chosen}`}
        disabled={chosen === null || paused}
        onPress={() => chosen !== null && send({ type: 'guessYear', year: chosen })}
      />
    </>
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
      {isTug(game) && <TeamRope game={game} />}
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
  const { view, isYou, nameOf, player, suspense } = game;
  const year = view.song!.year;

  return (
    <Reveal game={game} onShowResults={onShowResults}>
      {isTug(game) && <TeamRope game={game} before={!hasReached(suspense.step, 'score')} />}
      <View>
        {byDistance(view.results, year).map(({ playerId, answer, points }) => {
          const total = isTug(game) ? undefined : (player(playerId)?.score ?? 0);
          const guesses = memberGuesses(game, playerId);
          const distance = distanceLabel(answer, year);
          const gained = isTug(game) ? upperFirst(stepsLabel(points)) : `+${points}`;
          return (
            <View key={playerId}>
              <Outcome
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
                gained={points > 0 ? gained : undefined}
                total={total}
                spoken={`${isYou(playerId) ? 'You' : nameOf(playerId)}: ${
                  answer === null ? '' : `${answer}, `
                }${distance}, ${
                  total === undefined ? stepsLabel(points) : `${points} points, ${total} in total`
                }`}
              />
              {guesses !== null && (
                <AppText variant="small" tone="muted" style={styles.guesses}>
                  {guesses}
                </AppText>
              )}
            </View>
          );
        })}
      </View>
    </Reveal>
  );
}

/** "Anna 1984, Kim no guess": how a team came to its year. Null when it guessed as one. */
function memberGuesses({ view, isYou }: Game, teamId: string): string | null {
  const members = view.teams.find(({ id }) => id === teamId)?.members ?? [];
  if (!members.some(({ guess }) => typeof guess === 'number')) return null;
  return members
    .map(({ id, name, guess }) => `${isYou(id) ? 'You' : name} ${guess ?? 'no guess'}`)
    .join(', ');
}

const styles = StyleSheet.create({ guesses: { paddingTop: space.xs } });
