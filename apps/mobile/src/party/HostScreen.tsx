import { View } from 'react-native';

import { space } from '../theme';
import { AppText, Banner, Button, RecordStage, Screen } from '../ui';
import { BackButton } from './HeaderButton';
import { NameField } from './NameField';
import { ProblemScreen } from './ProblemScreen';
import { ServerField } from './ServerField';
import { problemCopy } from './text';
import { type EntryProps, useEntry } from './useEntry';

/** Starts a new room. */
export function HostScreen(props: EntryProps) {
  const { client, canPlayMusic, onEntered, onBack } = props;
  const entry = useEntry(props);
  const { party, inApp } = entry;
  const create = () => entry.submit((server, name) => client.create(server, name, canPlayMusic));

  if (entry.problem) {
    return (
      <ProblemScreen
        {...problemCopy(entry.problem, { code: null, server: entry.server, inApp })}
        onBack={entry.dismissProblem}
      >
        <Button size="large" label="Try again" icon="replay" onPress={create} />
        {inApp && (
          <Button variant="quiet" label="Change the address" onPress={entry.dismissProblem} />
        )}
      </ProblemScreen>
    );
  }

  return (
    <Screen
      header={<BackButton onPress={onBack} />}
      footer={<Button size="large" label="Open the room" loading={entry.busy} onPress={create} />}
    >
      <RecordStage question={'Open\nthe\ndoors'} playing />
      {party.code !== null && !entry.busy && (
        <Banner
          title={`You still have a place in room ${party.code}`}
          message="Opening a new room gives it up."
          action={{ label: 'Go back in', onPress: onEntered }}
        />
      )}
      <AppText tone="muted">
        You get a code to share. Friends join from the browser on their own phone, no app needed.
      </AppText>
      <View style={{ gap: space.l }}>
        <NameField
          value={entry.name}
          onChange={entry.setName}
          error={entry.nameProblem}
          taken={false}
          onSubmit={create}
        />
        {inApp && (
          <ServerField
            explain
            value={entry.serverText}
            onChange={entry.setServer}
            error={entry.serverError}
            onSubmit={create}
          />
        )}
      </View>
    </Screen>
  );
}
