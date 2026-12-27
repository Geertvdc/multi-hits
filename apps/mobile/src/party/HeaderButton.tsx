import { space } from '../theme';
import { IconButton } from '../ui';

// Lines up the icon with the text below it, not the space around the icon.
const edge = { marginLeft: -space.s };

export const BackButton = ({ onPress }: { onPress: () => void }) => (
  <IconButton icon="back" label="Back" variant="plain" onPress={onPress} style={edge} />
);

export const LeaveButton = ({ onPress }: { onPress: () => void }) => (
  <IconButton icon="leave" label="Leave the room" variant="plain" onPress={onPress} style={edge} />
);
