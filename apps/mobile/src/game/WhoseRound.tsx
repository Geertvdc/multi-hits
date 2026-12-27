import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, Button, PlayerBadge, RecordStage } from '../ui';
import {
  Frame,
  Headline,
  Note,
  Outcome,
  PlayerTile,
  Progress,
  useIsShort,
  useStageSize,
  waitingLabel,
} from './Frame';
import { type Game, useStatePer } from './game';
import { Reveal } from './Reveal';
import { whoseVerdict } from './wording';

type Props = { game: Game; onShowResults: (() => void) | undefined };

export function WhoseRound({ game, onShowResults }: Props) {
  if (game.view.phase === 'revealed') return <Answer game={game} onShowResults={onShowResults} />;
  return <Question game={game} />;
}

function Question({ game }: { game: Game }) {
  const { view, can, send, paused, playing, isYou, nameOf, player } = game;
  const [picked, setPicked] = useStatePer<string | null>(`${view.round}-${view.you}`, null);
  const stage = useStageSize(can('guessOwner') ? 230 : 300);
  const guessing = can('guessOwner');
  const choice = player(picked);
  const answer = typeof view.yourAnswer === 'string' ? view.yourAnswer : null;

  const footer = guessing ? (
    <Button
      size="large"
      label={choice ? `Lock in ${isYou(choice.id) ? 'yourself' : choice.name}` : 'Pick a player'}
      disabled={!choice || paused}
      onPress={() => choice && send({ type: 'guessOwner', playerId: choice.id })}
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
        question={'Whose\nsong\nis it?'}
        claim={answer === null ? null : `You said ${isYou(answer) ? 'yourself' : nameOf(answer)}`}
        maxSize={stage}
      />
      {guessing ? (
        <View style={styles.group}>
          <AppText variant="small" tone="muted">
            Is it yours? Keep a straight face and answer too.
          </AppText>
          <View accessibilityRole="radiogroup" accessibilityLabel="Players" style={styles.tiles}>
            {view.players.map(({ id }) => (
              <PlayerTile
                key={id}
                game={game}
                playerId={id}
                selected={id === picked}
                disabled={paused}
                onPress={() => setPicked(id)}
              />
            ))}
          </View>
        </View>
      ) : (
        <Progress game={game} title="Answers" />
      )}
    </Frame>
  );
}

function Answer({ game, onShowResults }: Props) {
  const { view, isYou, nameOf, player, identity } = game;
  const short = useIsShort();
  const order = [...view.results].sort((a, b) => b.points - a.points);

  return (
    <Reveal
      game={game}
      onShowResults={onShowResults}
      headline={
        <View style={styles.group}>
          <Headline {...whoseVerdict(game)} />
          {/* A single owner already has a badge in the list below. */}
          {view.ownerIds.length > 1 && !short && (
            <View style={styles.owners}>
              {view.ownerIds.map((id) => (
                <PlayerBadge key={id} {...identity(id)} />
              ))}
            </View>
          )}
        </View>
      }
    >
      <View>
        {order.map(({ playerId, answer, correct, points }) => {
          const isOwner = view.ownerIds.includes(playerId);
          const said =
            answer === null
              ? 'No answer'
              : `Said ${isYou(String(answer)) ? 'you' : nameOf(String(answer))}`;
          const detail = isOwner ? 'Picked this song' : correct ? `${said}, right!` : said;
          const total = player(playerId)?.score ?? 0;
          return (
            <Outcome
              key={playerId}
              game={game}
              playerId={playerId}
              detail={detail}
              gained={points > 0 ? `+${points}` : undefined}
              total={total}
              spoken={`${isYou(playerId) ? 'You' : nameOf(playerId)}: ${detail}, ${points} points, ${total} in total`}
            />
          );
        })}
      </View>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.s },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  owners: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
