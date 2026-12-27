import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  colours,
  CONTENT_WIDTH,
  decadeLabel,
  decadeTheme,
  decadeThemes,
  playerColours,
  space,
  THEMED_DECADES,
  type PlayerColourName,
} from '../theme';
import {
  AppText,
  Banner,
  Button,
  Chip,
  Confetti,
  CountdownRing,
  gapLabel,
  Icon,
  ICON_NAMES,
  IconButton,
  PlayerBadge,
  PlayerRow,
  QrCode,
  RecordReveal,
  RecordStage,
  RoomCode,
  Screen,
  Segmented,
  Sheet,
  Sleeve,
  Spinner,
  Stepper,
  TextField,
  Timeline,
  Toast,
  TokenPips,
  useToast,
  Vinyl,
  YearDial,
  type TimelineSong,
} from '../ui';

/**
 * Every component and state, for developers. `/gallery?view=game` and `/gallery?view=reveal` show
 * the reference screens on their own.
 */
export default function Gallery() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  if (!__DEV__) return <Redirect href="/" />;
  if (view === 'game' || view === 'reveal')
    return <ReferenceGame startRevealed={view === 'reveal'} />;
  return <Components />;
}

const song = (year: number, title: string, artist: string): TimelineSong => ({
  id: `${title}-${year}`,
  year,
  title,
  artist,
});

const CRATE: readonly TimelineSong[] = [
  song(1956, 'Hound Dog', 'Elvis Presley'),
  song(1958, 'Johnny B. Goode', 'Chuck Berry'),
  song(1964, 'You Really Got Me', 'The Kinks'),
  song(1967, 'Respect', 'Aretha Franklin'),
  song(1971, 'Imagine', 'John Lennon'),
  song(1977, "Stayin' Alive", 'Bee Gees'),
  song(1984, 'Take On Me', 'a-ha'),
  song(1987, 'Never Gonna Give You Up', 'Rick Astley'),
  song(1991, 'Smells Like Teen Spirit', 'Nirvana'),
  song(1998, 'Believe', 'Cher'),
  song(2003, 'Crazy in Love', 'Beyoncé, JAY-Z'),
  song(2009, 'Bad Romance', 'Lady Gaga'),
  song(2014, 'Uptown Funk', 'Mark Ronson, Bruno Mars'),
  song(2019, 'Blinding Lights', 'The Weeknd'),
  song(2023, 'Flowers', 'Miley Cyrus'),
];

const slotsOf = (songs: readonly TimelineSong[]) =>
  songs.map((_, index) => index).concat(songs.length);

/**
 * The game screen to copy: who is up and how long they have, the record with the question, the
 * crate, and one button in reach of the thumb that says exactly what will happen.
 */
function ReferenceGame({ startRevealed }: { startRevealed: boolean }) {
  const crate = [CRATE[3]!, CRATE[6]!, CRATE[8]!, CRATE[10]!];
  const answer = song(1980, 'Another One Bites the Dust', 'Queen');
  const [slot, setSlot] = useState<number | null>(startRevealed ? 1 : null);
  const [revealed, setRevealed] = useState(startRevealed);
  const [deadlineAt] = useState(() => Date.now() + 42_000);
  const [serverNow] = useState(() => Date.now());
  const width = Math.min(useWindowDimensions().width, CONTENT_WIDTH + 2 * space.m) - 2 * space.m;

  const years = crate.map(({ year }) => year);
  const where = slot === null ? null : gapLabel(years, slot);
  const right = slot === 1;
  const shown = revealed && right ? [crate[0]!, answer, ...crate.slice(1)] : crate;

  const header = (
    <View style={styles.header}>
      <View style={styles.flex}>
        <PlayerBadge name="Anna" colour="coral" showName you />
      </View>
      <TokenPips count={2} />
      {!revealed && (
        <CountdownRing deadlineAt={deadlineAt} serverNow={serverNow} totalSeconds={60} size={56} />
      )}
    </View>
  );
  const footer = revealed ? (
    <Button
      size="large"
      label="Next song"
      icon="skip"
      onPress={() => {
        setRevealed(false);
        setSlot(null);
      }}
    />
  ) : (
    <Button
      size="large"
      label={where === null ? 'Pick a gap' : 'Place it here'}
      accessibilityHint={where ?? undefined}
      disabled={where === null}
      onPress={() => setRevealed(true)}
    />
  );

  return (
    <View style={styles.flex}>
      <Screen header={header} footer={footer} style={styles.game}>
        {revealed ? (
          <View style={styles.answer}>
            <AppText variant="display" tone={right ? 'good' : 'bad'}>
              {right ? 'Spot on!' : 'Not there'}
            </AppText>
            <RecordReveal {...answer} seed={answer.id} side={Math.min(width, 400) * 0.7} playing />
          </View>
        ) : (
          <RecordStage playing question={'Where\ndoes\nit go?'} claim={where} />
        )}
        <Timeline
          label="Your records"
          songs={shown}
          openSlots={revealed ? [] : slotsOf(crate)}
          selectedSlot={revealed ? null : slot}
          onSelectSlot={setSlot}
          highlightId={revealed && right ? answer.id : undefined}
        />
      </Screen>
      {revealed && right && <Confetti colour={decadeTheme(answer.year).base} />}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="title">{title}</AppText>
      {children}
    </View>
  );
}

function Components() {
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const [burst, setBurst] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [year, setYear] = useState(1984);
  const [name, setName] = useState('Anna');
  const [mode, setMode] = useState('timeline');
  const [songsToWin, setSongsToWin] = useState(7);
  const [decades, setDecades] = useState<readonly number[]>([1970, 1980, 2010]);
  const [slot, setSlot] = useState<number | null>(2);
  const [longSlot, setLongSlot] = useState<number | null>(null);
  const [now] = useState(() => Date.now());

  return (
    <View style={styles.flex}>
      <Screen style={styles.page}>
        <AppText variant="hero">{'Multi\nHits'}</AppText>
        <AppText tone="muted">Every component of the app, in every state.</AppText>

        <Section title="Sleeves">
          <View style={styles.wrap}>
            {THEMED_DECADES.map((decade) => (
              <Sleeve key={decade} year={decade + 4} seed="a" size={104} />
            ))}
            {THEMED_DECADES.map((decade) => (
              <Sleeve key={decade} year={decade + 6} seed="d" size={104} />
            ))}
            {THEMED_DECADES.map((decade) => (
              <Sleeve key={decade} year={decade} seed="k" size={104} />
            ))}
            <Sleeve faceDown size={104} />
          </View>
          <Sleeve year={1977} title="Stayin' Alive" artist="Bee Gees" size="xl" />
        </Section>

        <Section title="Record">
          <View style={styles.middle}>
            <Vinyl playing={playing} size={280} />
          </View>
          <View style={styles.row}>
            <Button
              style={styles.flex}
              label={playing ? 'Pause' : 'Play'}
              icon={playing ? 'pause' : 'play'}
              onPress={() => setPlaying(!playing)}
            />
            <IconButton icon="skip" label="Next song" onPress={() => undefined} size={48} />
          </View>
          <RecordReveal year={2014} title="Uptown Funk" artist="Mark Ronson, Bruno Mars" />
        </Section>

        <Section title="Timeline">
          <Timeline
            label="Choosing a gap"
            songs={CRATE.slice(5, 9)}
            openSlots={slotsOf(CRATE.slice(5, 9))}
            selectedSlot={slot}
            onSelectSlot={setSlot}
          />
          <Timeline
            label="Placed by Anna, others bet"
            songs={CRATE.slice(3, 6)}
            openSlots={[3]}
            markers={[
              { slot: 1, kind: 'placement', name: 'Anna', colour: 'coral' },
              { slot: 2, kind: 'challenge', name: 'Bram', colour: 'sky' },
              { slot: 0, kind: 'challenge', name: 'Kim Li', colour: 'lime' },
            ]}
          />
          <Timeline
            label="Fifteen records"
            songs={CRATE}
            openSlots={slotsOf(CRATE)}
            selectedSlot={longSlot}
            onSelectSlot={setLongSlot}
          />
          <Timeline label="Just revealed" songs={CRATE.slice(8, 9)} highlightId={CRATE[8]!.id} />
        </Section>

        <Section title="Year">
          <YearDial value={year} onChange={setYear} />
        </Section>

        <Section title="Buttons">
          <Button size="large" label="Start the game" icon="play" onPress={() => undefined} />
          <Button label="Primary" onPress={() => undefined} />
          <Button label="Secondary" variant="secondary" icon="share" onPress={() => undefined} />
          <Button label="Leave the game" variant="danger" icon="leave" onPress={() => undefined} />
          <Button label="Quiet" variant="quiet" onPress={() => undefined} />
          <View style={styles.row}>
            <Button style={styles.flex} label="Disabled" disabled onPress={() => undefined} />
            <Button style={styles.flex} label="Loading" loading onPress={() => undefined} />
          </View>
          <View style={styles.wrap}>
            <IconButton icon="settings" label="Settings" onPress={() => undefined} />
            <IconButton icon="help" label="Help" variant="plain" onPress={() => undefined} />
            <IconButton icon="pause" label="Pause" disabled onPress={() => undefined} />
            <Spinner label="Loading" />
          </View>
          <View style={styles.wrap}>
            {ICON_NAMES.map((icon) => (
              <Icon key={icon} name={icon} label={icon} size={26} />
            ))}
          </View>
        </Section>

        <Section title="Choices">
          <Segmented
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'timeline', label: 'Timeline' },
              { value: 'year', label: 'Closest year' },
              { value: 'whose', label: 'Whose song?' },
            ]}
          />
          <Stepper
            label="Records to win"
            hint="Seven takes about half an hour"
            value={songsToWin}
            min={3}
            max={15}
            describe={(value) => `${value} records`}
            onChange={setSongsToWin}
          />
          <View style={styles.wrap}>
            {THEMED_DECADES.map((decade) => (
              <Chip
                key={decade}
                label={decadeLabel(decade)}
                accessibilityLabel={`${decade}s`}
                fill={decadeThemes[decade].base}
                ink={decadeThemes[decade].ink}
                selected={decades.includes(decade)}
                onPress={() =>
                  setDecades(
                    decades.includes(decade)
                      ? decades.filter((other) => other !== decade)
                      : [...decades, decade],
                  )
                }
              />
            ))}
          </View>
          <View style={styles.wrap}>
            <Chip label="Rock" selected onPress={() => undefined} />
            <Chip label="Soul" selected={false} disabled onPress={() => undefined} />
          </View>
          <TextField label="Your name" value={name} onChangeText={setName} maxLength={16} />
          <TextField
            label="Room code"
            look="code"
            defaultValue="BKMX"
            error="There is no room with this code"
          />
          <TextField
            label="Search"
            icon="search"
            placeholder="Artist or title"
            hint="Pick 3 to 10"
          />
        </Section>

        <Section title="Players">
          <View>
            <PlayerRow
              name="Anna"
              colour="coral"
              score={6}
              scoreUnit="records"
              tokens={3}
              active
              you
              host
            />
            <PlayerRow name="Bram de Wit" colour="sky" score={4} tokens={1} jukebox answered />
            <PlayerRow name="Kim Li" colour="lime" score={3} tokens={0} answered={false} />
            <PlayerRow name="Maximiliana Long" colour="violet" score={12} gained={3} />
            <PlayerRow name="Joost" colour="teal" score={2} offline onPress={() => undefined} />
          </View>
          <View style={styles.wrap}>
            {(Object.keys(playerColours) as PlayerColourName[]).map((colour) => (
              <PlayerBadge key={colour} name={colour} colour={colour} />
            ))}
          </View>
          <View style={styles.wrap}>
            <PlayerBadge name="Anna Bos" colour="pink" size="l" host jukebox />
            <PlayerBadge name="Tom" colour="amber" size="l" offline />
            <TokenPips count={3} max={5} size={26} />
          </View>
        </Section>

        <Section title="Joining">
          <RoomCode code="BKMX" />
          <View style={styles.middle}>
            <QrCode value="http://192.168.1.20:8787/join/BKMX" label="QR code to join room BKMX" />
          </View>
        </Section>

        <Section title="Messages">
          <Banner title="Waiting for two more players" message="A game needs at least three." />
          <Banner
            tone="warning"
            title="Bram dropped out"
            message="The game goes on without them after 30 seconds."
          />
          <Banner
            tone="error"
            title="Spotify is not open"
            message="Open Spotify on this phone, then try again."
            action={{ label: 'Try again', onPress: () => undefined }}
          />
          <View style={styles.toasts}>
            <Toast message="Link copied" tone="good" />
            <Toast message="Kim is back" />
          </View>
          <View style={styles.wrap}>
            <CountdownRing deadlineAt={now + 48_000} serverNow={now} totalSeconds={60} />
            <CountdownRing deadlineAt={now + 5_000} serverNow={now} totalSeconds={60} size={92} />
          </View>
          <Button
            variant="secondary"
            label="Show a message"
            onPress={() => toast({ message: 'Link copied', tone: 'good' })}
          />
          <Button variant="secondary" label="Open a sheet" onPress={() => setSheet(true)} />
          <Button variant="secondary" label="Celebrate" onPress={() => setBurst(burst + 1)} />
        </Section>

        <Section title="Lettering">
          <AppText variant="hero">1984</AppText>
          <AppText variant="display">Display</AppText>
          <AppText variant="title">Title</AppText>
          <AppText variant="heading">Heading</AppText>
          <AppText>Body text for explanations of a line or two.</AppText>
          <AppText variant="strong">Strong text</AppText>
          <AppText variant="label">Label</AppText>
          <AppText variant="small" tone="muted">
            Small and muted
          </AppText>
        </Section>
      </Screen>

      <Sheet visible={sheet} title="Leave the game?" onClose={() => setSheet(false)}>
        <AppText>The others can play on. You can come back with the same code.</AppText>
        <Button variant="danger" label="Leave" onPress={() => setSheet(false)} />
        <Button variant="quiet" label="Stay" onPress={() => setSheet(false)} />
      </Sheet>
      {burst > 0 && <Confetti burst={burst} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60 },
  game: { justifyContent: 'space-between', gap: space.m },
  answer: { gap: space.m },
  page: { gap: space.xxl },
  section: { gap: space.m },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  middle: { alignItems: 'center' },
  toasts: { alignItems: 'flex-start', gap: space.xs, backgroundColor: colours.background },
});
