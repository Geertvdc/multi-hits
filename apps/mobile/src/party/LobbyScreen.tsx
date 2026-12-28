import { isTeamMode, LIMITS } from '@multi-hits/game';
import type { RoomPlayer, RoomView } from '@multi-hits/protocol';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FavouritesPicker } from '../favourites';
import { SettingsEditor, TeamPicker } from '../game';
import { useAppSettings } from '../settings';
import { colours, radii, space } from '../theme';
import { AppText, Button, haptics, Icon, PlayerBadge, Screen, Sheet, useToast } from '../ui';
import { GamePoster } from './GamePoster';
import { LeaveButton } from './HeaderButton';
import { InviteCard } from './InviteCard';
import type { PartyClient } from './PartyClient';
import { PlayerCrowd } from './PlayerCrowd';
import { nameOf, startBlockedText, usesFavourites } from './text';

type Props = {
  client: PartyClient;
  room: RoomView;
  server: string;
  /** False while reconnecting. */
  online: boolean;
  banner?: ReactNode;
  /** Connection problems of the music on this phone. */
  jukebox?: ReactNode;
  onChooseMusic: () => void;
  onLeave: () => void;
};

const MODES = ['timeline', 'year', 'whose', 'teamTimeline', 'tugOfWar', 'proveIt'] as const;

/** Where everybody gathers before a game. */
export function LobbyScreen({
  client,
  room,
  server,
  online,
  banner,
  jukebox,
  onChooseMusic,
  onLeave,
}: Props) {
  const [sheet, setSheet] = useState<'settings' | 'favourites' | null>(null);
  const [chosen, setChosen] = useState<RoomPlayer | null>(null);
  const { settings: own, update } = useAppSettings();
  useWelcome(room);

  const { players, settings } = room;
  const isHost = room.you === room.hostId;
  const hostName = nameOf(room, room.hostId) ?? 'the host';
  const here = players.filter((player) => player.online).length;
  const { min, max } = LIMITS.players[settings.mode];
  const picks = own.favourites.length;
  const wantsFavourites = usesFavourites(settings);
  const missesFavourites = settings.mode === 'whose' && picks < LIMITS.favourites.min;
  const blocked = startBlockedText(room);
  const waitingText = blocked ?? `Everyone’s ready. ${hostName} can start the game.`;

  return (
    <>
      <Screen
        header={
          <View style={styles.header}>
            <LeaveButton onPress={onLeave} />
            <AppText variant="heading" style={styles.flex}>
              {isHost ? 'Your room' : `${hostName}’s room`}
            </AppText>
          </View>
        }
        footer={
          isHost ? (
            <>
              {blocked !== null && (
                <AppText
                  variant="label"
                  tone="muted"
                  align="center"
                  accessibilityLiveRegion="polite"
                >
                  {blocked}
                </AppText>
              )}
              <Button
                size="large"
                icon="play"
                label="Start the game"
                accessibilityHint={blocked ?? undefined}
                disabled={!online || blocked !== null}
                onPress={() => client.start()}
              />
            </>
          ) : (
            <View style={styles.waiting}>
              <Icon name="record" size={24} colour={colours.signal} />
              <AppText variant="strong" style={styles.shrink} accessibilityLiveRegion="polite">
                {waitingText}
              </AppText>
            </View>
          )
        }
      >
        {banner}
        <InviteCard code={room.code} server={server} />

        <View style={styles.section}>
          <AppText variant="title">{here === 1 ? 'Just you so far' : `${here} players in`}</AppText>
          <PlayerCrowd
            players={players}
            you={room.you}
            hostId={room.hostId}
            jukeboxId={room.jukeboxId}
            openPlaces={Math.max(min - here, here < max ? 1 : 0)}
            showFavourites={wantsFavourites}
            onChoose={isHost && online ? setChosen : undefined}
          />
        </View>

        {isTeamMode(settings.mode) && (
          <View style={styles.section}>
            <View>
              <AppText variant="title">The teams</AppText>
              <AppText tone="muted">
                Tap {isHost ? 'a name' : 'your name'} to switch sides. The teams don’t have to be
                equal.
              </AppText>
            </View>
            <TeamPicker
              players={players.map((player) => ({ ...player, offline: !player.online }))}
              canMove={(id) => online && (isHost || id === room.you)}
              onMove={(id, team) => client.setTeam(id, team)}
              onShuffle={isHost && online ? () => client.shuffleTeams() : undefined}
            />
          </View>
        )}

        {wantsFavourites && (
          <Button
            variant={missesFavourites ? 'primary' : 'secondary'}
            icon="record"
            label={picks === 0 ? 'Pick my favourites' : `My favourites (${picks})`}
            onPress={() => setSheet('favourites')}
          />
        )}

        <GamePoster
          room={room}
          onChange={isHost && online ? () => setSheet('settings') : undefined}
        />

        <View style={styles.section}>
          <View style={styles.music}>
            <Icon
              name="speaker"
              size={28}
              colour={room.jukeboxId === null ? colours.textMuted : colours.signal}
            />
            <View style={styles.flex}>
              <AppText variant="strong">{musicTitle(room)}</AppText>
              {room.jukeboxId === null && (
                <AppText variant="small" tone="muted">
                  One phone with the Multi Hits app can play the songs
                </AppText>
              )}
            </View>
            {isHost && (
              <Button
                variant="quiet"
                label="Change"
                accessibilityHint="Choose who plays the music"
                disabled={!online}
                onPress={onChooseMusic}
              />
            )}
          </View>
          {jukebox}
        </View>
      </Screen>

      <Sheet visible={sheet === 'settings'} title="The game" onClose={() => setSheet(null)}>
        <SettingsEditor
          settings={settings}
          onChange={(next) => client.updateSettings(next)}
          playerCount={here}
          modes={MODES}
          favouritesAvailable
          disabled={!online}
        />
        <Button label="Done" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet visible={sheet === 'favourites'} title="My favourites" onClose={() => setSheet(null)}>
        <AppText tone="muted">
          Only you see which songs you pick. Choose ones your friends might know you for.
        </AppText>
        <FavouritesPicker
          value={own.favourites}
          onChange={(favourites) => update({ favourites })}
          {...LIMITS.favourites}
        />
      </Sheet>

      <PlayerSheet
        room={room}
        player={players.find(({ id }) => id === chosen?.id) ?? null}
        onClose={() => setChosen(null)}
        onKick={(id) => client.kick(id)}
        onGiveMusic={(id) => client.setJukebox(id)}
      />
    </>
  );
}

function musicTitle(room: RoomView): string {
  if (room.jukeboxId === null) return 'No music from the app';
  if (room.jukeboxId === room.you) return 'This phone plays the music';
  return `${nameOf(room, room.jukeboxId) ?? 'Someone'}’s phone plays the music`;
}

/** Announces everyone who comes in after us. */
function useWelcome(room: RoomView): void {
  const toast = useToast();
  const known = useRef<ReadonlySet<string> | null>(null);
  const welcome = useEffectEvent((names: readonly string[]) => {
    haptics.success();
    toast({ message: names.length === 1 ? `${names[0]} is in!` : `${names.join(', ')} are in!` });
  });

  useEffect(() => {
    const before = known.current;
    known.current = new Set(room.players.map(({ id }) => id));
    const names = room.players.filter(({ id }) => before && !before.has(id)).map((p) => p.name);
    if (names.length > 0) welcome(names);
  }, [room.players]);
}

type PlayerSheetProps = {
  room: RoomView;
  player: RoomPlayer | null;
  onClose: () => void;
  onKick: (playerId: string) => void;
  onGiveMusic: (playerId: string) => void;
};

function PlayerSheet({ room, player, onClose, onKick, onGiveMusic }: PlayerSheetProps) {
  const act = (action: (playerId: string) => void) => {
    if (player) action(player.id);
    onClose();
  };
  return (
    <Sheet visible={player !== null} title={player?.name ?? ''} onClose={onClose}>
      {player && (
        <>
          <View style={styles.music}>
            <PlayerBadge name={player.name} colour={player.colour} size="l" />
            <AppText tone="muted" style={styles.flex}>
              {!player.online
                ? 'Offline. They come back by themselves when their phone does.'
                : player.canPlayMusic
                  ? 'Has the app, so this phone can play the music.'
                  : 'Plays in a browser, which can’t play the music.'}
            </AppText>
          </View>
          {player.canPlayMusic && player.online && player.id !== room.jukeboxId && (
            <Button
              variant="secondary"
              icon="speaker"
              label="Play the music here"
              onPress={() => act(onGiveMusic)}
            />
          )}
          <Button
            variant="danger"
            icon="trash"
            label={`Remove ${player.name}`}
            onPress={() => act(onKick)}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  section: { gap: space.m },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    minHeight: 62,
  },
  music: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    borderRadius: radii.sleeve,
  },
});
