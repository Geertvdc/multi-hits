import type { ViewProps } from 'react-native';

type Options = {
  label: string;
  value: number;
  min: number;
  max: number;
  text: string;
  /** Arrow keys and swipes. */
  step: number;
  /** Page up and page down. */
  bigStep?: number;
  /** The receiver keeps the result between `min` and `max`. */
  change: (by: number) => void;
  disabled?: boolean;
};

/** Makes a view a slider: swipe up or down on phones, arrow keys on the web. */
export function adjustable({
  label,
  value,
  min,
  max,
  text,
  step,
  bigStep = step,
  change,
  disabled = false,
}: Options): ViewProps {
  const steps: Record<string, number> = {
    ArrowUp: step,
    ArrowRight: step,
    ArrowDown: -step,
    ArrowLeft: -step,
    PageUp: bigStep,
    PageDown: -bigStep,
    Home: min - value,
    End: max - value,
  };
  return {
    accessible: true,
    focusable: !disabled,
    accessibilityRole: 'adjustable',
    accessibilityLabel: label,
    'aria-valuenow': value,
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuetext': text,
    'aria-disabled': disabled,
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
    onAccessibilityAction: ({ nativeEvent }) =>
      change(nativeEvent.actionName === 'increment' ? step : -step),
    onKeyDown: (event) => {
      const by = steps[event.nativeEvent.key];
      if (by === undefined) return;
      event.preventDefault();
      change(by);
    },
  };
}
