import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, Banner, Button, RoomCode, Screen, TextField } from '../ui';
import { isRoomCode, readJoinInput } from './address';
import { BackButton } from './HeaderButton';
import { NameField } from './NameField';
import { ProblemScreen } from './ProblemScreen';
import { ServerField } from './ServerField';
import { problemCopy } from './text';
import { type EntryProps, useEntry } from './useEntry';

type Props = EntryProps & {
  /** From the link that was opened. */
  invitedTo?: string;
};

/** Joins a room by code. A link or QR code brings the code along. */
export function JoinScreen({ invitedTo = '', ...props }: Props) {
  const { client, canPlayMusic, onEntered, onBack } = props;
  const entry = useEntry(props);
  const { party, inApp } = entry;
  const linkCode = readJoinInput(invitedTo).code;
  const [code, setCode] = useState(linkCode);
  const [codeError, setCodeError] = useState<string>();
  /** An invitation shows the code as a poster instead of a field to fill in. */
  const [invited, setInvited] = useState(isRoomCode(linkCode));

  // Someone who opens the link again is simply back.
  const alreadyIn = invited && party.status === 'idle' && !party.problem && party.code === code;
  const enter = useEffectEvent(onEntered);
  useEffect(() => {
    if (alreadyIn) enter();
  }, [alreadyIn]);

  function join() {
    const validCode = isRoomCode(code);
    setCodeError(validCode ? undefined : wrongCode(code));
    if (!validCode) return;
    entry.submit((server, name) => client.join(server, code, name, canPlayMusic));
  }

  function changeCode(text: string) {
    const input = readJoinInput(text);
    setCode(input.code);
    setCodeError(undefined);
    if (input.server) entry.setServer(input.server);
  }

  function typeAnotherCode() {
    entry.dismissProblem();
    setInvited(false);
    setCode('');
  }

  if (entry.problem) {
    const wrongRoom = entry.problem === 'roomNotFound';
    return (
      <ProblemScreen
        {...problemCopy(entry.problem, { code, server: entry.server, inApp })}
        onBack={entry.dismissProblem}
      >
        {wrongRoom ? (
          <Button size="large" label="Type the code again" onPress={typeAnotherCode} />
        ) : (
          <Button size="large" label="Try again" icon="replay" onPress={join} />
        )}
        {wrongRoom ? (
          <Button variant="quiet" label={`Try ${code} once more`} onPress={join} />
        ) : (
          <Button variant="quiet" label="Use another code" onPress={typeAnotherCode} />
        )}
      </ProblemScreen>
    );
  }

  return (
    <Screen
      header={<BackButton onPress={onBack} />}
      footer={<Button size="large" label="Join" loading={entry.busy} onPress={join} />}
    >
      {invited ? (
        <View style={styles.invitation}>
          <AppText variant="hero">{'You’re\ninvited'}</AppText>
          <RoomCode code={code} size={76} />
          <Button
            variant="quiet"
            label="Use another code"
            onPress={typeAnotherCode}
            style={styles.another}
          />
        </View>
      ) : (
        <AppText variant="hero">{'Join the\nparty'}</AppText>
      )}
      {party.code !== null && !entry.busy && (
        <Banner
          title={`You still have a place in room ${party.code}`}
          message="Joining another room gives it up."
          action={{ label: 'Go back in', onPress: onEntered }}
        />
      )}
      {!invited && (
        <TextField
          label="Room code"
          look="code"
          placeholder="ABCD"
          value={code}
          onChangeText={changeCode}
          error={codeError}
          hint="Four letters, on the host’s screen"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect={false}
          autoFocus
        />
      )}
      <NameField
        value={entry.name}
        onChange={entry.setName}
        error={entry.nameProblem}
        taken={entry.nameTaken}
        onSubmit={join}
        autoFocus={invited}
      />
      {inApp && (
        <ServerField
          value={entry.serverText}
          onChange={entry.setServer}
          error={entry.serverError}
          onSubmit={join}
        />
      )}
    </Screen>
  );
}

const wrongCode = (code: string) =>
  code.length < 4 ? 'A code has four letters' : 'Codes never have an I or an O';

const styles = StyleSheet.create({
  // Lines up the text, not the space around it.
  another: { marginLeft: -space.m },
  invitation: { gap: space.l, alignItems: 'flex-start' },
});
