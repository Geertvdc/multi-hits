import {
  ENCORE_ROUNDS,
  LIMITS,
  MAX_TOKENS,
  ROPE_STEPS,
  STARTING_TOKENS,
  yearPoints,
  type Mode,
} from '@multi-hits/game';
import type { ReactNode } from 'react';

import {
  AdvicePicture,
  BettingPicture,
  BidPicture,
  GapPicture,
  OwnerScorePicture,
  PickingPicture,
  PointsPicture,
  ProofPicture,
  RecordPicture,
  RopePicture,
  TeamsPicture,
  WhosePicture,
  YearPicture,
} from './pictures';

export type Step = { title: string; text: string; picture: ReactNode };
export type Guide = { name: string; players: string; steps: readonly Step[]; winning: string };

const count = (mode: Mode) => `${LIMITS.players[mode].min} to ${LIMITS.players[mode].max} players`;
const { min, max } = LIMITS.favourites;

export const guides: Record<Mode, Guide> = {
  timeline: {
    name: 'Timeline',
    players: count('timeline'),
    steps: [
      {
        title: 'Listen',
        text: `One phone plays a hit, without a title or a year. You start with one record and ${STARTING_TOKENS} tokens.`,
        picture: <RecordPicture />,
      },
      {
        title: 'Find its place',
        text: 'Your turn? Tap the gap where the song belongs between your records. Get it right and the record is yours.',
        picture: <GapPicture />,
      },
      {
        title: 'Bet against it',
        text: `Not your turn? Bet a token on another gap. If the player is wrong and you are right, you win the record. Naming the artist and title earns the player a token, up to ${MAX_TOKENS}.`,
        picture: <BettingPicture />,
      },
    ],
    winning: 'The first to collect enough records wins. The host chooses how many.',
  },
  year: {
    name: 'Closest year',
    players: count('year'),
    steps: [
      {
        title: 'Listen',
        text: 'One phone plays a hit, without a title or a year. Everyone guesses the same song.',
        picture: <RecordPicture />,
      },
      {
        title: 'Guess the year',
        text: 'When did it first come out? Set the dial and lock it in. Nobody sees your guess until the reveal.',
        picture: <YearPicture />,
      },
      {
        title: 'Closer is better',
        text: `${yearPoints(0, 0)} points for the exact year, ${yearPoints(1, 0)} if you are 1 year off, ${yearPoints(3, 0)} for up to 3 years and ${yearPoints(5, 0)} for up to 5.`,
        picture: <PointsPicture />,
      },
    ],
    winning: `Most points after the last round wins. Level at the top? Then an encore decides, up to ${ENCORE_ROUNDS} extra songs.`,
  },
  whose: {
    name: 'Whose song?',
    players: `${count('whose')}, each on their own screen`,
    steps: [
      {
        title: 'Pick your favourites',
        text: `Choose ${min} to ${max} songs you love before the game. The others only see how many you picked.`,
        picture: <PickingPicture />,
      },
      {
        title: 'Guess whose it is',
        text: 'One of those songs plays. Everyone picks a player. Is it yours? Guess along, so you don’t give it away.',
        picture: <WhosePicture />,
      },
      {
        title: 'Know your friends',
        text: 'Right guess: 2 points. Your own song: 2 points if some of the others find you, but not all of them.',
        picture: <OwnerScorePicture />,
      },
    ],
    winning: `Most points after the last round wins. Level at the top? Then an encore decides, up to ${ENCORE_ROUNDS} extra songs.`,
  },
  teamTimeline: {
    name: 'Team Timeline',
    players: `${count('teamTimeline')} in two teams`,
    steps: [
      {
        title: 'Pick a side',
        text: `A-side or B-side? The teams don’t have to be equal. Each team fills one timeline together and starts with one record and ${STARTING_TOKENS} tokens.`,
        picture: <TeamsPicture />,
      },
      {
        title: 'Take turns to decide',
        text: 'Talk it over, but one of you has the last word: someone else each time. With your own phones, tap the gap you would choose. Only your team sees it.',
        picture: <AdvicePicture />,
      },
      {
        title: 'Steal from the others',
        text: `Think the other team is wrong? Bet a token on another gap. If you are right, the record is yours. Naming the artist and title earns a team a token, up to ${MAX_TOKENS}.`,
        picture: <BettingPicture />,
      },
    ],
    winning: 'The first team to collect enough records wins. The host chooses how many.',
  },
  tugOfWar: {
    name: 'Tug of war',
    players: `${count('tugOfWar')} in two teams`,
    steps: [
      {
        title: 'Guess together',
        text: 'Both teams guess the year of every song. On one phone you agree on a year. With your own phones everybody guesses, and the average counts: one wild guess hurts you all.',
        picture: <YearPicture />,
      },
      {
        title: 'Pull the rope',
        text: 'The closest team pulls the rope one step its way, or two when it is spot on. Equally close? Then nothing moves.',
        picture: <RopePicture />,
      },
    ],
    winning: `${ROPE_STEPS} steps ahead and the rope is over the line: you win. If nobody gets there, the team that is ahead after the last round wins.`,
  },
  proveIt: {
    name: 'Prove it',
    players: `${count('proveIt')} in two teams`,
    steps: [
      {
        title: 'Make a bid',
        text: 'How close can you get to the year? “Within 5 years.” The other team can go lower: “Within 3!” Nobody has to know the song. Bluffing is allowed.',
        picture: <BidPicture />,
      },
      {
        title: 'Say “Prove it!”',
        text: 'Don’t believe them? Then they have to name the year. Close enough and the point is theirs. If not, it is yours.',
        picture: <ProofPicture />,
      },
      {
        title: 'Talk it over',
        text: 'One phone lies in the middle, with a half for each team. With your own phones one of you decides, someone else for every song, and the others send suggestions.',
        picture: <TeamsPicture />,
      },
    ],
    winning: `Most points after the last round wins. Level at the top? Then an encore decides, up to ${ENCORE_ROUNDS} extra songs.`,
  },
};
