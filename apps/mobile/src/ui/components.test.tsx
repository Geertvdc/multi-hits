import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  AppText,
  Button,
  Chip,
  PlayerRow,
  RoomCode,
  Segmented,
  Sleeve,
  Stepper,
  Timeline,
  YearDial,
} from '.';

const songs = [
  { id: 'a', year: 1967, title: 'Respect', artist: 'Aretha Franklin' },
  { id: 'b', year: 1984, title: 'Take On Me', artist: 'a-ha' },
];

test('a player picks a gap in the timeline', async () => {
  const onSelectSlot = jest.fn();
  await render(
    <Timeline songs={songs} openSlots={[0, 1, 2]} selectedSlot={2} onSelectSlot={onSelectSlot} />,
  );
  // The crate is drawn once its width is known.
  await fireEvent(screen.getByLabelText('Records'), 'layout', {
    nativeEvent: { layout: { width: 320, height: 300, x: 0, y: 0 } },
  });

  expect(screen.getByRole('radio', { name: 'After 1984' })).toBeChecked();
  expect(screen.getByLabelText('1984, Take On Me, a-ha')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Between 1967 and 1984' }));

  expect(onSelectSlot).toHaveBeenCalledWith(1);
});

test('a gap with a bet says whose it is and cannot be chosen', async () => {
  await render(
    <Timeline
      songs={songs}
      openSlots={[2]}
      markers={[
        { slot: 1, kind: 'placement', name: 'Anna', colour: 'coral' },
        { slot: 0, kind: 'challenge', name: 'Bram', colour: 'sky' },
      ]}
    />,
  );
  await fireEvent(screen.getByLabelText('Records'), 'layout', {
    nativeEvent: { layout: { width: 320, height: 300, x: 0, y: 0 } },
  });

  expect(screen.getByLabelText('Between 1967 and 1984, placed by Anna')).toBeOnTheScreen();
  expect(screen.getByLabelText('Before 1967, Bram bets on this')).toBeOnTheScreen();
  expect(screen.getAllByRole('radio')).toHaveLength(1);
});

function Dial({ onChange }: { onChange: (year: number) => void }) {
  const [year, setYear] = useState(1984);
  return (
    <GestureHandlerRootView>
      <YearDial
        value={year}
        max={2026}
        onChange={(next) => {
          setYear(next);
          onChange(next);
        }}
      />
    </GestureHandlerRootView>
  );
}

test('the year can be set with keys, by typing and by swiping up or down', async () => {
  const onChange = jest.fn();
  await render(<Dial onChange={onChange} />);

  await fireEvent.press(screen.getByRole('button', { name: '10 years later' }));
  expect(onChange).toHaveBeenLastCalledWith(1994);

  const slider = screen.getByRole('adjustable', { name: 'Year' });
  await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(onChange).toHaveBeenLastCalledWith(1993);

  const input = screen.getByLabelText('Year, type a year from 1950 to 2026');
  await fireEvent.changeText(input, '20');
  expect(onChange).toHaveBeenCalledTimes(2);
  await fireEvent.changeText(input, '2020');
  expect(onChange).toHaveBeenLastCalledWith(2020);

  await fireEvent.press(screen.getByRole('button', { name: '10 years later' }));
  expect(onChange).toHaveBeenLastCalledWith(2026);
  expect(screen.getByRole('button', { name: '1 year later' })).toBeDisabled();
});

test('a button that is loading does nothing', async () => {
  const onPress = jest.fn();
  await render(<Button label="Start" loading onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
  expect(onPress).not.toHaveBeenCalled();
});

test('a stepper stops at its limits', async () => {
  const onChange = jest.fn();
  await render(<Stepper label="Rounds" value={20} min={5} max={20} step={5} onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Rounds: more' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Rounds: less' }));
  expect(onChange).toHaveBeenCalledWith(15);
});

test('screen readers hear everything about a player, a code spelled out, and no hidden song', async () => {
  await render(
    <>
      <PlayerRow name="Anna" colour="coral" score={1} tokens={1} host offline answered={false} />
      <RoomCode code="BKMX" />
      <Sleeve faceDown />
    </>,
  );
  expect(
    screen.getByLabelText('Anna, host, offline, 1 points, 1 token, still thinking'),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Room code: B, K, M, X')).toBeOnTheScreen();
  expect(screen.getByLabelText('Hidden record')).toBeOnTheScreen();
});

test('the space bar chooses, once per press', async () => {
  const onChip = jest.fn();
  const onSegment = jest.fn();
  await render(
    <>
      <Chip label="Rock" selected={false} onPress={onChip} />
      <Segmented
        label="Game"
        value="a"
        options={[
          { value: 'a', label: 'One' },
          { value: 'b', label: 'Two' },
        ]}
        onChange={onSegment}
      />
    </>,
  );
  const preventDefault = jest.fn();
  const type = (element: ReturnType<typeof screen.getByRole>, key: string, repeat = false) =>
    fireEvent(element, 'keyDown', { nativeEvent: { key, repeat }, preventDefault });
  await type(screen.getByRole('checkbox', { name: 'Rock' }), ' ');
  await type(screen.getByRole('checkbox', { name: 'Rock' }), ' ', true);
  await type(screen.getByRole('checkbox', { name: 'Rock' }), 'a');
  await type(screen.getByRole('radio', { name: 'Two' }), ' ');
  expect(onChip).toHaveBeenCalledTimes(1);
  expect(onSegment).toHaveBeenCalledWith('b');
  expect(preventDefault).toHaveBeenCalledTimes(3);
});

test('a poster is read with spaces instead of line breaks', async () => {
  await render(<AppText variant="hero">{'Phone\nin the\nmiddle'}</AppText>);
  expect(screen.getByRole('header', { name: 'Phone in the middle' })).toBeOnTheScreen();
});
