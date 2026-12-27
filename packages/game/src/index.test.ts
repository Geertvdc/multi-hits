import { describe, expect, test } from 'vitest';

import {
  activePlayer,
  awardBonus,
  canChallenge,
  challenge,
  createGame,
  isCorrectSlot,
  isOver,
  MAX_TOKENS,
  nextTurn,
  openSlots,
  placeSong,
  reveal,
  type Game,
  type GameSong,
} from './index';

const song = (year: number): GameSong => ({ id: String(year), year });

/** Ann has 1980 and 2000, Bob has 1990, and the song to guess is from 1985. */
function gameInProgress(changes: Partial<Game<GameSong>> = {}): Game<GameSong> {
  const game = createGame({
    playerNames: ['Ann', 'Bob', 'Cas'],
    songs: [1, 2, 3, 4, 5].map((n) => song(1960 + n)),
  });
  const [ann, bob, cas] = game.players;
  return {
    ...game,
    players: [
      { ...ann!, timeline: [song(1980), song(2000)] },
      { ...bob!, timeline: [song(1990)] },
      { ...cas!, timeline: [song(1970)] },
    ],
    song: song(1985),
    ...changes,
  };
}

const years = (game: Game<GameSong>, player: number) =>
  game.players[player]!.timeline.map(({ year }) => year);

describe('starting a game', () => {
  test('gives everyone one song and uses every song exactly once', () => {
    const songs = Array.from({ length: 20 }, (_, i) => song(1970 + i));
    const game = createGame({ playerNames: ['Ann', 'Bob'], songs });

    const dealt = [...game.players.flatMap(({ timeline }) => timeline), game.song, ...game.deck];
    expect(game.players.map(({ timeline }) => timeline.length)).toEqual([1, 1]);
    expect(dealt.map(({ year }) => year).sort()).toEqual(songs.map(({ year }) => year));
  });

  test('refuses too few players or songs', () => {
    const songs = [song(1980), song(1990)];
    expect(() => createGame({ playerNames: ['Ann'], songs })).toThrow('2 players');
    expect(() => createGame({ playerNames: ['Ann', 'Bob'], songs })).toThrow('enough songs');
  });
});

describe('placing', () => {
  test.each([
    [0, false],
    [1, true],
    [2, false],
  ])('1985 between 1980 and 2000: slot %i is %s', (slot, expected) => {
    expect(isCorrectSlot([song(1980), song(2000)], song(1985), slot)).toBe(expected);
  });

  test('accepts either side of a song from the same year', () => {
    expect(isCorrectSlot([song(1985)], song(1985), 0)).toBe(true);
    expect(isCorrectSlot([song(1985)], song(1985), 1)).toBe(true);
  });

  test('a correct placement adds the song in order', () => {
    const game = reveal(placeSong(gameInProgress(), 1));
    expect(game.songWinnerId).toBe('player-1');
    expect(years(game, 0)).toEqual([1980, 1985, 2000]);
  });

  test('a wrong placement without challenges gives the song to nobody', () => {
    const game = reveal(placeSong(gameInProgress(), 0));
    expect(game.songWinnerId).toBeNull();
    expect(years(game, 0)).toEqual([1980, 2000]);
  });

  test('refuses a place that does not exist', () => {
    expect(() => placeSong(gameInProgress(), 3)).toThrow('does not exist');
  });
});

describe('challenging', () => {
  test('a correct challenger pays a token and wins the song', () => {
    const game = reveal(challenge(placeSong(gameInProgress(), 0), 'player-2', 1));
    expect(game.songWinnerId).toBe('player-2');
    expect(years(game, 1)).toEqual([1985, 1990]);
    expect(game.players[1]!.tokens).toBe(1);
  });

  test('a challenge costs a token even when the active player was right', () => {
    const game = reveal(challenge(placeSong(gameInProgress(), 1), 'player-2', 0));
    expect(game.songWinnerId).toBe('player-1');
    expect(game.players[1]!.tokens).toBe(1);
  });

  test('the active player wins when both places are correct', () => {
    const sameYear = gameInProgress({ song: song(1980) });
    const game = reveal(challenge(placeSong(sameYear, 1), 'player-2', 0));
    expect(game.songWinnerId).toBe('player-1');
  });

  test('each place can be chosen once, and each player can challenge once', () => {
    const game = challenge(placeSong(gameInProgress(), 0), 'player-2', 1);
    expect(openSlots(game)).toEqual([2]);
    expect(canChallenge(game, 'player-2')).toBe(false);
    expect(() => challenge(game, 'player-3', 1)).toThrow('not available');
  });

  test('is not possible for the active player or without tokens', () => {
    const start = gameInProgress();
    const broke = start.players.map((player) => ({ ...player, tokens: 0 }));
    expect(canChallenge(placeSong(start, 0), 'player-1')).toBe(false);
    expect(canChallenge(placeSong({ ...start, players: broke }, 0), 'player-2')).toBe(false);
  });
});

describe('after the reveal', () => {
  test('the bonus adds one token, once, up to the maximum', () => {
    const revealed = reveal(placeSong(gameInProgress(), 1));
    const rewarded = awardBonus(revealed);
    expect(activePlayer(rewarded).tokens).toBe(3);
    expect(() => awardBonus(rewarded)).toThrow('already');

    const rich = revealed.players.map((player) => ({ ...player, tokens: MAX_TOKENS }));
    expect(activePlayer(awardBonus({ ...revealed, players: rich })).tokens).toBe(MAX_TOKENS);
  });

  test('the next player gets a new song, and play returns to the first player', () => {
    let game = gameInProgress({ deck: [song(1999), song(2001), song(2002), song(2003)] });
    const order: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      order.push(activePlayer(game).name);
      game = nextTurn(reveal(placeSong(game, 0)));
    }
    expect(order).toEqual(['Ann', 'Bob', 'Cas', 'Ann']);
    expect(game.song.year).toBe(2003);
    expect(game.challenges).toEqual([]);
  });

  test('the first player with enough songs wins', () => {
    const game = reveal(placeSong(gameInProgress({ songsToWin: 3 }), 1));
    expect(game.winnerIds).toEqual(['player-1']);
    expect(() => nextTurn(game)).toThrow('over');
  });

  test('a challenger can win the game', () => {
    const start = gameInProgress({ songsToWin: 3 });
    const [ann, bob, cas] = start.players;
    const players = [
      { ...ann!, timeline: [song(1980)] },
      { ...bob!, timeline: [song(1970), song(1990)] },
      cas!,
    ];
    const game = reveal(challenge(placeSong({ ...start, players }, 0), 'player-2', 1));
    expect(game.winnerIds).toEqual(['player-2']);
  });

  test('when songs run out, the longest timelines win', () => {
    const game = reveal(placeSong(gameInProgress({ deck: [], song: song(1995) }), 0));
    expect(isOver(game)).toBe(true);
    expect(game.winnerIds).toEqual(['player-1']);
  });
});

test('actions out of order are refused', () => {
  const game = gameInProgress();
  expect(() => reveal(game)).toThrow('only possible while challenging');
  expect(() => nextTurn(game)).toThrow('only possible while revealed');
  expect(() => placeSong(placeSong(game, 0), 1)).toThrow('only possible while placing');
});
