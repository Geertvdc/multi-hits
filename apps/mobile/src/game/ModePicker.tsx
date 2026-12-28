import { isTeamMode, type Mode } from '@multi-hits/game';

import { AppText, Segmented } from '../ui';
import { MODE_NAMES } from './mix';

type Props = {
  modes: readonly Mode[];
  value: Mode;
  onChange: (mode: Mode) => void;
  disabled?: boolean;
};

/** First whether teams play, then the game. All modes in one row would not fit on a phone. */
export function ModePicker({ modes, value, onChange, disabled }: Props) {
  const inTeams = isTeamMode(value);
  const inGroup = (teams: boolean) => modes.filter((mode) => isTeamMode(mode) === teams);
  const group = inGroup(inTeams);
  const hasBoth = inGroup(true).length > 0 && inGroup(false).length > 0;

  return (
    <>
      {hasBoth && (
        <Segmented
          label="Who plays against whom"
          value={inTeams ? 'teams' : 'solo'}
          options={[
            { value: 'solo', label: 'On your own' },
            { value: 'teams', label: 'Two teams' },
          ]}
          onChange={(choice) => onChange(inGroup(choice === 'teams')[0]!)}
          disabled={disabled}
        />
      )}
      {group.length > 1 ? (
        <Segmented
          label="Game"
          value={value}
          options={group.map((mode) => ({ value: mode, label: MODE_NAMES[mode] }))}
          onChange={onChange}
          disabled={disabled}
        />
      ) : (
        hasBoth && <AppText variant="heading">{MODE_NAMES[value]}</AppText>
      )}
    </>
  );
}
