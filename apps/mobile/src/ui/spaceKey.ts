import type { PressableProps } from 'react-native';

type KeyHandler = NonNullable<PressableProps['onKeyDown']>;

/**
 * Lets the space bar choose a checkbox or radio button on the web. React Native only does that for
 * buttons there; phones never send this key.
 */
export const onSpace =
  (choose: () => void): KeyHandler =>
  (event) => {
    const { key, repeat } = event.nativeEvent as { key: string; repeat?: boolean };
    if (key !== ' ') return;
    // Otherwise the page scrolls.
    event.preventDefault();
    if (!repeat) choose();
  };
