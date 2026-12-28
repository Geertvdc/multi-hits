import type { Song } from '@multi-hits/catalog';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { topArtistsAccess } from '../playback/spotifyTopArtists';
import { colours, radii, space } from '../theme';
import { AppText, Banner, Button } from '../ui';
import { SongRow } from './SongRow';
import { proposeFromSpotify, type FillProblem } from './spotifyArtists';

const texts: Record<FillProblem, { title: string; message: string; retry?: string }> = {
  notInstalled: {
    title: 'Spotify is missing',
    message: 'It is not on this phone. You can still search for songs below.',
  },
  cancelled: {
    title: 'Spotify is not connected',
    message: 'Tap Agree in Spotify to let us see your top artists. We only read their names.',
    retry: 'Try again',
  },
  offline: {
    title: 'No connection',
    message: 'Spotify can’t be reached. Check your internet and try again.',
    retry: 'Try again',
  },
  signInAgain: {
    title: 'Please sign in again',
    message: 'Spotify has forgotten this sign-in.',
    retry: 'Sign in',
  },
  notOnTheList: {
    title: 'No access yet',
    message:
      'Your Spotify account isn’t on the list for this app yet. Ask the owner to add you, or search for songs below.',
    retry: 'Try again',
  },
  tooBusy: {
    title: 'Spotify is busy',
    message: 'Wait a minute, then try again.',
    retry: 'Try again',
  },
  noMatches: {
    title: 'No matches this time',
    message: 'We don’t have more songs by your top artists. Search for some below.',
  },
  unknown: {
    title: 'That didn’t work',
    message: 'Spotify gave an answer we didn’t expect.',
    retry: 'Try again',
  },
};

type Status =
  | { readonly step: 'idle' }
  | { readonly step: 'busy' }
  | { readonly step: 'failed'; readonly problem: FillProblem }
  | { readonly step: 'proposed'; readonly songs: readonly Song[]; readonly off: readonly string[] };

type Props = {
  value: readonly string[];
  max: number;
  onAdd: (songIds: string[]) => void;
};

/** Proposes songs from the player's own Spotify. Nothing is picked before they say yes. */
export function SpotifyFill({ value, max, onAdd }: Props) {
  const [status, setStatus] = useState<Status>({ step: 'idle' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const room = max - value.length;
  if (!topArtistsAccess.available) return null;

  const ask = async () => {
    setStatus({ step: 'busy' });
    const result = await proposeFromSpotify({ access: topArtistsAccess, picked: value, room });
    if (!mounted.current) return;
    setStatus(
      result.ok
        ? { step: 'proposed', songs: result.songs, off: [] }
        : { step: 'failed', problem: result.problem },
    );
  };

  if (status.step === 'proposed') {
    const { songs, off } = status;
    // The player may have picked some by hand in the meantime.
    const wanted = songs
      .filter(({ id }) => !off.includes(id) && !value.includes(id))
      .slice(0, room)
      .map(({ id }) => id);
    return (
      <View style={styles.proposal}>
        <AppText variant="heading">From your top artists</AppText>
        <View>
          {songs
            .filter(({ id }) => !value.includes(id))
            .map((song) => (
              <SongRow
                key={song.id}
                song={song}
                picked={wanted.includes(song.id)}
                onToggle={(id) =>
                  setStatus({
                    ...status,
                    off: off.includes(id) ? off.filter((other) => other !== id) : [...off, id],
                  })
                }
              />
            ))}
        </View>
        <Button
          label={wanted.length === 1 ? 'Add this song' : `Add these ${wanted.length} songs`}
          disabled={wanted.length === 0}
          onPress={() => {
            onAdd(wanted);
            setStatus({ step: 'idle' });
          }}
        />
        <Button variant="quiet" label="No thanks" onPress={() => setStatus({ step: 'idle' })} />
      </View>
    );
  }

  if (status.step === 'failed') {
    const { title, message, retry } = texts[status.problem];
    return (
      <Banner
        tone="warning"
        title={title}
        message={message}
        action={
          retry === undefined
            ? { label: 'OK', onPress: () => setStatus({ step: 'idle' }) }
            : { label: retry, onPress: () => void ask() }
        }
      />
    );
  }

  if (room <= 0) return null;
  return (
    <Button
      variant="secondary"
      icon="record"
      label="Fill from my Spotify"
      loading={status.step === 'busy'}
      accessibilityHint="Suggests songs by the artists you play most"
      onPress={() => void ask()}
    />
  );
}

const styles = StyleSheet.create({
  proposal: {
    gap: space.s,
    padding: space.m,
    backgroundColor: colours.raised,
    borderRadius: radii.control,
  },
});
