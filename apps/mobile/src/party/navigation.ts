import { router } from 'expo-router';

/** Someone who opened a link has no earlier screen. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
