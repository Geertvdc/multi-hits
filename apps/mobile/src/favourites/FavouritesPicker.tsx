import { searchSongs, songById, songs } from '@multi-hits/catalog';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, Banner, Button, TextField } from '../ui';
import { PickedCrate } from './PickedCrate';
import { SongRow } from './SongRow';
import { SpotifyFill } from './SpotifyFill';

const PAGE = 12;

export type FavouritesPickerProps = {
  /** Song IDs, in the order they were picked. */
  value: readonly string[];
  onChange: (songIds: string[]) => void;
  min: number;
  max: number;
};

/** Search and pick songs. Grows with its content, so put it in something that scrolls. */
export function FavouritesPicker({ value, onChange, min, max }: FavouritesPickerProps) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  // Typing stays quick, the list follows.
  const wanted = useDeferredValue(query);
  // One more than shown tells whether there is more.
  const found = useMemo(() => searchSongs(wanted, limit + 1), [wanted, limit]);
  const shown = found.slice(0, limit);
  const full = value.length >= max;
  const searching = wanted.trim() !== '';

  // Rows keep the same function, so picking one song does not draw all of them again.
  const latest = useRef({ value, onChange, max });
  useEffect(() => {
    latest.current = { value, onChange, max };
  });
  const toggle = useCallback((id: string) => {
    const { value: picked, onChange: change, max: most } = latest.current;
    if (picked.includes(id)) change(picked.filter((other) => other !== id));
    else if (picked.length < most) change([...picked, id]);
  }, []);

  const picked = value.map((id) => songById(id)).filter((song) => song !== undefined);

  if (songs.length === 0) {
    return <Banner title="No songs yet" message="The song list in this version is empty." />;
  }

  return (
    <View style={styles.picker}>
      <View style={styles.group}>
        <Count count={value.length} min={min} max={max} />
        <PickedCrate songs={picked} min={min} max={max} onRemove={toggle} />
      </View>

      <SpotifyFill value={value} max={max} onAdd={(ids) => onChange([...value, ...ids])} />

      <View style={styles.group}>
        <TextField
          label="Find a song"
          icon="search"
          placeholder="Artist or title"
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setLimit(PAGE);
          }}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        <View accessibilityLiveRegion="polite">
          <AppText variant="label" tone="muted">
            {!searching
              ? 'Or start with one of these'
              : found.length === 0
                ? `Nothing found for “${wanted.trim()}”`
                : found.length > limit
                  ? `The first ${limit} songs`
                  : found.length === 1
                    ? '1 song'
                    : `${found.length} songs`}
          </AppText>
        </View>
        {searching && found.length === 0 && (
          <AppText tone="muted">
            We don’t have every song. Try another one, or only the artist’s name.
          </AppText>
        )}
        <View>
          {shown.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              picked={value.includes(song.id)}
              blocked={full && !value.includes(song.id)}
              onToggle={toggle}
            />
          ))}
        </View>
        {found.length > limit && (
          <Button
            variant="secondary"
            label="Show more"
            onPress={() => setLimit((current) => current + 2 * PAGE)}
          />
        )}
      </View>
    </View>
  );
}

function Count({ count, min, max }: { count: number; min: number; max: number }) {
  const enough = count >= min;
  const rest =
    count >= max ? 'your crate is full' : enough ? 'all set, or add more' : `at least ${min}`;
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${count} of ${max}, ${rest}`}
      style={styles.count}
    >
      <AppText
        variant="title"
        heading={false}
        tone={enough ? 'signal' : 'default'}
        style={styles.number}
      >
        {count} of {max}
      </AppText>
      <AppText variant="label" tone="muted" style={styles.shrink}>
        {rest}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.l },
  group: { gap: space.s },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: space.s },
  number: { flexShrink: 0 },
  shrink: { flexShrink: 1 },
});
