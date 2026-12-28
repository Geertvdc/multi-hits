import { isTeamMode, type Settings } from '@multi-hits/game';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { playerProblem, songProblem } from '../game/mix';
import { SettingsEditor } from '../game/SettingsEditor';
import { TeamPicker } from '../game/TeamPicker';
import { colours, radii, space } from '../theme';
import { AppText, Button, Icon, IconButton, PlayerBadge, Screen, TextField } from '../ui';
import { Tactile } from '../ui/Tactile';
import type { SavedLocalGame } from './savedGame';
import {
  addPlayer,
  LOCAL_MODES,
  type LocalPlayer,
  type LocalSetup,
  MAX_PLAYERS,
  nameProblem,
  shuffleTeams,
  teamProblem,
  withPlayers,
} from './setup';

type Props = {
  setup: LocalSetup;
  onChange: (setup: LocalSetup) => void;
  saved: SavedLocalGame;
  onContinue: () => void;
  onStart: (setup: LocalSetup) => void;
  onExit: () => void;
};

/** Who plays, and with which songs. */
export function SetupScreen({ setup, onChange, saved, onContinue, onStart, onExit }: Props) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { players, settings } = setup;

  /** Adds what was typed. Returns the new setup, or null when the name does not work. */
  const commit = (): LocalSetup | null => {
    if (draft.trim() === '') return setup;
    const problem = nameProblem(players, draft);
    if (problem !== null) {
      setError(problem);
      return null;
    }
    const next = withPlayers(setup, addPlayer(players, draft));
    onChange(next);
    setDraft('');
    setError(undefined);
    return next;
  };

  const changeSettings = (next: Settings) => {
    const ownLength =
      setup.ownLength || next.songsToWin !== settings.songsToWin || next.rounds !== settings.rounds;
    // The suggested length also depends on the game.
    onChange(withPlayers({ ...setup, settings: next, ownLength }, players));
  };

  // A name that is still in the field counts, because Start adds it.
  const typed = draft.trim() !== '' && nameProblem(players, draft) === null ? 1 : 0;
  const count = players.length + typed;
  const problem =
    playerProblem(settings.mode, count) ??
    teamProblem(settings.mode, typed ? addPlayer(players, draft) : players) ??
    songProblem(settings, count);

  const changePlayers = (next: readonly LocalPlayer[]) => onChange(withPlayers(setup, next));
  const remove = (name: string) => changePlayers(players.filter((player) => player.name !== name));
  const inTeams = isTeamMode(settings.mode);

  const start = () => {
    const next = commit();
    if (next) onStart(next);
  };

  return (
    <Screen
      header={
        <View style={styles.header}>
          <IconButton icon="back" label="Back" variant="plain" onPress={onExit} />
          <AppText variant="strong" tone="muted">
            One phone
          </AppText>
        </View>
      }
      footer={
        <>
          {problem !== null && (
            <View accessibilityLiveRegion="polite">
              <AppText variant="small" tone="muted" align="center">
                {problem}
              </AppText>
            </View>
          )}
          <Button
            size="large"
            label="Start the game"
            icon="play"
            disabled={problem !== null}
            accessibilityHint={problem ?? undefined}
            onPress={start}
          />
        </>
      }
      style={styles.content}
    >
      {saved.exists && saved.summary !== null && (
        <View style={styles.saved}>
          <View>
            <AppText variant="heading">Still going</AppText>
            <AppText variant="small" tone="muted">
              {saved.summary}
            </AppText>
          </View>
          <Button label="Continue game" icon="play" onPress={onContinue} />
          <AppText variant="small" tone="muted">
            Starting a new game replaces this one.
          </AppText>
        </View>
      )}

      <View style={styles.group}>
        <AppText variant="display">Who’s in?</AppText>
        {/* Above the players, so it doesn't slide behind the keyboard as they are added. */}
        {players.length < MAX_PLAYERS && (
          <View style={styles.add}>
            <View style={styles.flex}>
              <TextField
                ref={input}
                label="Add a player"
                value={draft}
                placeholder={players.length === 0 ? 'Who goes first?' : 'Name'}
                error={error}
                maxLength={16}
                autoCapitalize="words"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="done"
                submitBehavior="submit"
                onChangeText={(text) => {
                  setDraft(text);
                  setError(undefined);
                }}
                onSubmitEditing={commit}
              />
            </View>
            <IconButton
              icon="plus"
              label="Add player"
              size={52}
              disabled={draft.trim() === ''}
              onPress={() => {
                if (commit()) input.current?.focus();
              }}
              style={styles.plus}
            />
          </View>
        )}
        {inTeams && players.length > 0 && (
          <>
            <AppText variant="small" tone="muted">
              Tap a name to switch sides. The teams don’t have to be equal.
            </AppText>
            <TeamPicker
              players={players.map((player) => ({ ...player, id: player.name }))}
              canMove={() => true}
              onMove={(name, team) =>
                changePlayers(
                  players.map((player) => (player.name === name ? { ...player, team } : player)),
                )
              }
              onRemove={remove}
              onShuffle={() => changePlayers(shuffleTeams(players))}
            />
          </>
        )}
        {!inTeams && players.length > 0 && (
          <View style={styles.players}>
            {players.map(({ name, colour }) => (
              <Tactile
                key={name}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${name}`}
                depth={3}
                edge="#0A0807"
                onPress={() => remove(name)}
                faceStyle={styles.player}
              >
                <PlayerBadge name={name} colour={colour} size="s" />
                <AppText variant="strong">{name}</AppText>
                <Icon name="close" size={14} colour={colours.textMuted} />
              </Tactile>
            ))}
          </View>
        )}
      </View>

      <SettingsEditor
        settings={settings}
        onChange={changeSettings}
        playerCount={count}
        modes={LOCAL_MODES}
        favouritesAvailable={false}
        compact
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginLeft: -space.s },
  content: { gap: space.l },
  group: { gap: space.s },
  players: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 48,
    paddingLeft: space.xs,
    paddingRight: space.s,
    borderRadius: radii.control,
    backgroundColor: colours.high,
  },
  add: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
  /** Level with the field, below its label. */
  plus: { marginTop: 28 },
  saved: {
    gap: space.s,
    padding: space.m,
    backgroundColor: colours.raised,
    borderRadius: radii.sleeve,
    borderLeftWidth: 6,
    borderLeftColor: colours.signal,
  },
});
