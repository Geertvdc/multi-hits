import { type Genre, DECADES, GENRES } from '@multi-hits/catalog';
import { LIMITS, type Mode, type Settings } from '@multi-hits/game';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  colours,
  decadeLabel,
  decadeTheme,
  fonts,
  radii,
  space,
  themedDecade,
  THEMED_DECADES,
} from '../theme';
import { AppText, Button, Chip, Icon, Segmented, Stepper } from '../ui';
import { SleeveArt } from '../ui/sleeves/SleeveArt';
import { Tactile } from '../ui/Tactile';
import {
  GENRE_NAMES,
  matchingSongs,
  MODE_NAMES,
  songProblem,
  suggestedLength,
  timelineMinutes,
} from './mix';

const EXPLANATIONS: Record<Mode, string> = {
  timeline:
    'Put each song in the right place among your records. Others can bet that you are wrong.',
  year: 'Everyone guesses the year. The closer you are, the more points you get.',
  whose: 'Everyone picks favourites. Then guess whose song is playing.',
};

export interface SettingsEditorProps {
  readonly settings: Settings;
  readonly onChange: (settings: Settings) => void;
  /** Used for the suggested length and the number of songs a game needs. */
  readonly playerCount: number;
  /** Modes to choose from. With only one, the choice is left out. */
  readonly modes: readonly Mode[];
  /** Whether players can pick favourites, which makes a mix by taste possible. */
  readonly favouritesAvailable: boolean;
  readonly disabled?: boolean;
}

/** Everything about the next game except who plays. */
export function SettingsEditor({
  settings,
  onChange,
  playerCount,
  modes,
  favouritesAvailable,
  disabled = false,
}: SettingsEditorProps) {
  const change = (changes: Partial<Settings>) => onChange({ ...settings, ...changes });
  const { mode } = settings;
  const usesCatalogue = mode !== 'whose';

  return (
    <View style={styles.editor}>
      <View style={styles.group}>
        {modes.length > 1 && (
          <Segmented
            label="Game"
            value={mode}
            options={modes.map((value) => ({ value, label: MODE_NAMES[value] }))}
            onChange={(value) => change({ mode: value })}
            disabled={disabled}
          />
        )}
        <AppText tone="muted">{EXPLANATIONS[mode]}</AppText>
      </View>

      <Length settings={settings} playerCount={playerCount} disabled={disabled} onChange={change} />

      {usesCatalogue && (
        <Group title="Decades">
          <DecadeCrate
            chosen={settings.decades}
            onChange={(decades) => change({ decades })}
            disabled={disabled}
          />
        </Group>
      )}

      {usesCatalogue && (
        <Group title="Genres">
          <Choices<Genre>
            all="All"
            options={GENRES}
            chosen={settings.genres}
            onChange={(genres) => change({ genres })}
            disabled={disabled}
            label={(genre) => GENRE_NAMES[genre]}
          />
        </Group>
      )}

      {usesCatalogue && favouritesAvailable && (
        <Group title="Song choice">
          <Segmented
            label="Song choice"
            value={settings.mix}
            options={[
              { value: 'catalogue', label: 'A bit of everything' },
              { value: 'taste', label: 'Your taste' },
            ]}
            onChange={(mix) => change({ mix })}
            disabled={disabled}
          />
          {settings.mix === 'taste' && (
            <AppText variant="small" tone="muted">
              More songs by artists the players picked as favourites.
            </AppText>
          )}
        </Group>
      )}

      <Group title="Time to answer">
        <Segmented
          label="Time to answer"
          value={settings.answerSeconds ?? 0}
          options={[
            { value: 0, label: 'No limit' },
            { value: 60, label: '60 seconds' },
            { value: 30, label: '30 seconds' },
          ]}
          onChange={(value) =>
            change({ answerSeconds: value === 60 || value === 30 ? value : null })
          }
          disabled={disabled}
        />
      </Group>

      {usesCatalogue && <SongCount settings={settings} playerCount={playerCount} />}
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="heading">{title}</AppText>
      {children}
    </View>
  );
}

type LengthProps = {
  settings: Settings;
  playerCount: number;
  disabled: boolean;
  onChange: (changes: Partial<Settings>) => void;
};

function Length({ settings, playerCount, disabled, onChange }: LengthProps) {
  const suggestion = suggestedLength(playerCount);
  const suggest = (value: number, suggested: number) =>
    value === suggested ? undefined : `We suggest ${suggested}`;

  if (settings.mode === 'timeline') {
    const { songsToWin } = settings;
    const time = `About ${timelineMinutes(songsToWin, Math.max(2, playerCount))} minutes`;
    return (
      <Stepper
        label="Records to win"
        hint={[time, suggest(songsToWin, suggestion.songsToWin)].filter(Boolean).join('. ')}
        value={songsToWin}
        {...LIMITS.songsToWin}
        describe={(value) => `${value} records`}
        onChange={(value) => onChange({ songsToWin: value })}
        disabled={disabled}
      />
    );
  }
  return (
    <Stepper
      label="Rounds"
      hint={suggest(settings.rounds, suggestion.rounds) ?? 'One song per round'}
      value={settings.rounds}
      {...LIMITS.rounds}
      describe={(value) => `${value} rounds`}
      onChange={(rounds) => onChange({ rounds })}
      disabled={disabled}
    />
  );
}

type ChoicesProps<Value> = {
  all: string;
  options: readonly Value[];
  /** Empty means all. */
  chosen: readonly Value[];
  onChange: (chosen: Value[]) => void;
  disabled: boolean;
  label: (value: Value) => string;
};

function Choices<Value extends string | number>({
  all,
  options,
  chosen,
  onChange,
  disabled,
  label,
}: ChoicesProps<Value>) {
  return (
    <View style={styles.chips}>
      <Chip
        label={all}
        selected={chosen.length === 0}
        disabled={disabled}
        onPress={() => onChange([])}
      />
      {options.map((option) => (
        <Chip
          key={option}
          label={label(option)}
          selected={chosen.includes(option)}
          disabled={disabled}
          onPress={() => onChange(toggled(options, chosen, option))}
        />
      ))}
    </View>
  );
}

/** The decades as sleeves. With nothing chosen, everything plays. */
function DecadeCrate({
  chosen,
  onChange,
  disabled,
}: {
  chosen: readonly number[];
  onChange: (chosen: number[]) => void;
  disabled: boolean;
}) {
  const [width, setWidth] = useState(0);
  const options = DECADES.length > 0 ? DECADES : THEMED_DECADES;
  const columns = Math.min(4, options.length);
  const side = Math.floor(Math.min(104, (width - (columns - 1) * space.xs) / columns));
  const art = Math.round(side * 0.56);
  const all = chosen.length === 0;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.group}>
      <View style={styles.chips}>
        {options.map((decade) => {
          const isOn = all || chosen.includes(decade);
          const theme = decadeTheme(decade);
          return (
            <Tactile
              key={decade}
              accessibilityRole="checkbox"
              accessibilityLabel={`${decade}s`}
              accessibilityHint={all ? 'Plays only this decade' : undefined}
              aria-checked={isOn}
              disabled={disabled}
              haptic="select"
              depth={3}
              edge={isOn ? '#0A0807' : undefined}
              onPress={() => onChange(toggled(options, chosen, decade))}
              faceStyle={[
                styles.sleeve,
                { width: side, height: side, backgroundColor: theme.accent },
                !isOn && styles.off,
              ]}
            >
              {width > 0 && (
                <>
                  <SleeveArt
                    decade={themedDecade(decade)}
                    seed={`crate-${decade}`}
                    width={side}
                    height={art}
                  />
                  <AppText
                    allowFontScaling={false}
                    align="center"
                    style={{
                      fontFamily: fonts.display,
                      fontSize: side * 0.32,
                      lineHeight: side - art,
                      letterSpacing: -1,
                      color: theme.accentInk,
                    }}
                  >
                    {decadeLabel(decade)}
                  </AppText>
                </>
              )}
            </Tactile>
          );
        })}
      </View>
      {!all && (
        <Button
          variant="quiet"
          label="Play all decades"
          disabled={disabled}
          onPress={() => onChange([])}
        />
      )}
    </View>
  );
}

/** Everything chosen is the same as no choice at all, so both give an empty list. */
function toggled<Value>(options: readonly Value[], chosen: readonly Value[], value: Value) {
  const next = options.filter((option) =>
    option === value ? !chosen.includes(option) : chosen.includes(option),
  );
  return next.length === options.length ? [] : next;
}

function SongCount({ settings, playerCount }: { settings: Settings; playerCount: number }) {
  const count = matchingSongs(settings);
  const problem = songProblem(settings, playerCount);
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${count} songs match. ${problem ?? ''}`.trim()}
      style={[styles.count, problem !== null && styles.short]}
    >
      <Icon
        name={problem === null ? 'record' : 'warning'}
        size={28}
        colour={problem === null ? colours.signal : colours.bad}
      />
      <View style={styles.countText}>
        <AppText variant="strong">
          {count === 1 ? '1 song matches' : `${count} songs match`}
        </AppText>
        {problem !== null && (
          <AppText variant="small" tone="bad">
            {problem}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { gap: space.l },
  group: { gap: space.s },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sleeve: { borderRadius: radii.sleeve, overflow: 'hidden' },
  off: { opacity: 0.32 },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 60,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    backgroundColor: colours.raised,
    borderRadius: radii.sleeve,
    borderLeftWidth: 6,
    borderLeftColor: colours.signal,
  },
  short: { borderLeftColor: colours.bad },
  countText: { flex: 1 },
});
