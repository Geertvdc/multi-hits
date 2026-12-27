import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen, PageHeader } from '.';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
const show = (saved?: { summary: string }, party?: { code: string }) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HomeScreen saved={saved} party={party} />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

test.each([
  ['Host a party', '/host'],
  ['Join', '/join'],
  ['One phone', '/local'],
  ['How to play', '/how-to-play'],
  ['Settings', '/settings'],
])('%s goes to %s', async (name, path) => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name }));
  expect(mockRouter.push).toHaveBeenCalledWith(path);
});

test('an unfinished game can be continued, and only then', async () => {
  await show();
  expect(screen.queryByRole('button', { name: 'Continue game' })).toBeNull();
  await show({ summary: 'Timeline, Anna is up' });
  expect(screen.getByText('Timeline, Anna is up')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue game' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/local?continue=1');
});

test('a device that still has a place in a party can go back to it', async () => {
  await show(undefined, { code: 'ABCD' });
  expect(screen.getByText('Room ABCD kept your place')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your party' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/party');
});

test('going back from a page that was opened from a link leads home', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  await render(<PageHeader title="Settings" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});
