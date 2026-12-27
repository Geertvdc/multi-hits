import { MAX_NAME_LENGTH } from '@multi-hits/protocol';
import { View } from 'react-native';

import { space } from '../theme';
import { Button, TextField } from '../ui';
import { otherName } from './text';

type Props = {
  value: string;
  onChange: (name: string) => void;
  error?: string;
  /** Offers another name with one tap. */
  taken: boolean;
  onSubmit: () => void;
  autoFocus?: boolean;
};

export function NameField({ value, onChange, error, taken, onSubmit, autoFocus }: Props) {
  const suggestion = otherName(value.trim(), MAX_NAME_LENGTH);
  return (
    <View style={{ gap: space.xs }}>
      <TextField
        label="Your name"
        placeholder="What do friends call you?"
        value={value}
        onChangeText={onChange}
        error={error}
        maxLength={MAX_NAME_LENGTH}
        autoCapitalize="words"
        autoComplete="given-name"
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
      {taken && (
        <Button
          variant="secondary"
          label={`Use “${suggestion}”`}
          onPress={() => onChange(suggestion)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}
    </View>
  );
}
