import type { PlaybackProblem } from './playback';

export interface ProblemText {
  readonly title: string;
  readonly explanation: string;
  readonly nextStep: string;
}

const texts: Record<PlaybackProblem, ProblemText> = {
  notInstalled: {
    title: 'Spotify is missing',
    explanation: 'The music plays through the Spotify app, and it is not on this phone.',
    nextStep: 'Install Spotify, sign in, then try again.',
  },
  notPremium: {
    title: 'Spotify Premium needed',
    explanation: 'Spotify only lets Premium accounts start a chosen song.',
    nextStep: 'Sign in to Spotify with a Premium account, then try again.',
  },
  cancelled: {
    title: 'Spotify is not connected yet',
    explanation: 'We came back from Spotify before it gave this app permission.',
    nextStep: 'Try again, and tap Agree if Spotify asks for it.',
  },
  offline: {
    title: 'No internet',
    explanation: 'Spotify cannot be reached right now.',
    nextStep: 'Check Wi-Fi or mobile data, then try again.',
  },
  connectionLost: {
    title: 'Lost touch with Spotify',
    explanation: 'Spotify stopped responding. This can happen when it has been quiet for a while.',
    nextStep: 'Try again. Spotify may open for a moment, and the song starts from the beginning.',
  },
  unplayable: {
    title: 'This song will not play',
    explanation: 'Spotify cannot play it on this account or in this country.',
    nextStep: 'Try once more, or skip to another song.',
  },
  unknown: {
    title: 'The music did not start',
    explanation: 'Something went wrong between this app and Spotify.',
    nextStep: 'Open Spotify to check that it works, then come back and try again.',
  },
};

/** What to tell the players. Never mentions the song. */
export function problemText(problem: PlaybackProblem): ProblemText {
  return texts[problem];
}
