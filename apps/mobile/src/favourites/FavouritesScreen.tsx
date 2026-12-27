import { LIMITS } from '@multi-hits/game';

import { PageHeader } from '../home/PageHeader';
import { useAppSettings } from '../settings';
import { AppText, Screen, Spinner } from '../ui';
import { FavouritesPicker } from './FavouritesPicker';

const { min, max } = LIMITS.favourites;

/** Favourites are kept on this device and used in every party you join. */
export function FavouritesScreen() {
  const { settings, ready, update } = useAppSettings();
  return (
    <Screen header={<PageHeader title="Your favourites" />}>
      <AppText>
        Pick {min} to {max} songs you love. They come up in Whose song?, where the others guess that
        you picked them. Until then, they only see how many you have.
      </AppText>
      {ready ? (
        <FavouritesPicker
          value={settings.favourites}
          onChange={(favourites) => update({ favourites })}
          min={min}
          max={max}
        />
      ) : (
        <Spinner label="Loading" />
      )}
    </Screen>
  );
}
