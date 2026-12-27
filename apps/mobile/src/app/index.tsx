import { HomeScreen } from '../home';
import { useSavedLocalGame } from '../local/savedGame';

export default function Home() {
  const { summary } = useSavedLocalGame();
  return <HomeScreen saved={summary === null ? null : { summary }} />;
}
