import { HomeScreen } from '../home';
import { useSavedLocalGame } from '../local/savedGame';
import { partyClient, useParty } from '../party';

export default function Home() {
  const { summary } = useSavedLocalGame();
  const { code } = useParty(partyClient());
  return (
    <HomeScreen
      saved={summary === null ? null : { summary }}
      party={code === null ? null : { code }}
    />
  );
}
