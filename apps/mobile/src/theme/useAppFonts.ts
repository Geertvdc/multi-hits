import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { useFonts } from 'expo-font';

/** True when text can be shown. If a font fails to load, the app continues with system fonts. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    Archivo_400Regular,
    Archivo_600SemiBold,
    Archivo_700Bold,
    ArchivoBlack_400Regular,
  });
  return loaded || error !== null;
}
