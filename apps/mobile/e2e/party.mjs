// Plays a real party: the real server, the real web build, and one separate browser per player.
//
//   pnpm --filter @multi-hits/mobile build:web
//   node apps/mobile/e2e/party.mjs
//
// WEB_ROOT  folder with the web build, when it is not apps/mobile/dist
// SHOTS     folder for screenshots; none are made without it
// CHROME    path of Chrome, when it is not in the usual place on a Mac
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startBrowser } from './browser.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const WEB_ROOT = process.env.WEB_ROOT ?? here('../dist');
const SHOTS = process.env.SHOTS;
const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1200, height: 800 };
const ROUNDS = 5;

const step = (text) => console.log(`- ${text}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts the server. Port 0 lets the system choose a free one. */
async function startServer(port = 0) {
  const server = spawn(
    process.execPath,
    ['--import', 'tsx', process.env.SERVER_MAIN ?? 'src/main.ts'],
    {
      cwd: here('../../server'),
      env: { ...process.env, PORT: String(port), WEB_ROOT },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const exited = new Promise((resolve) => server.once('exit', resolve));
  let output = '';
  const address = await new Promise((resolve, reject) => {
    const read = (data) => {
      output += data;
      const match = /http:\/\/localhost:(\d+)/.exec(output);
      if (match) resolve({ origin: match[0], port: Number(match[1]) });
    };
    server.stdout.on('data', read);
    server.stderr.on('data', read);
    server.once('exit', () => reject(new Error(`The server did not start.\n${output}`)));
  });
  return {
    ...address,
    output: () => output,
    async stop() {
      server.kill('SIGTERM');
      await exited;
    },
  };
}

async function shoot(page, name) {
  if (!SHOTS) return;
  await sleep(900); // Let animations finish.
  await page.screenshot(join(SHOTS, `${name}-390.png`));
  await page.resize(LAPTOP);
  await sleep(500);
  await page.screenshot(join(SHOTS, `${name}-1200.png`));
  await page.resize(PHONE);
  await sleep(200);
}

/** What a player does next, the most important first. */
const MOVES = [
  /^Lock in/,
  'Prove it!',
  'Open the bidding',
  'Place it here',
  'Pass',
  'See who won',
  'Next song',
  'Play the encore',
  /^Reveal/,
];

const fits = (name, move) => (move instanceof RegExp ? move.test(name) : move === name);

/** Makes a choice when the screen asks for one, so its button starts to work. */
async function choose(page, controls) {
  const isOff = (label) => controls.some(({ name, enabled }) => !enabled && name === label);
  if (isOff('Turn the dial')) await page.click('button', '10 years earlier');
  const options = controls.filter(({ role, name, enabled }) => {
    if (role !== 'radio' || !enabled) return false;
    if (isOff('Pick a gap')) return /^(Before|After|Between)/.test(name);
    return isOff('Pick a player');
  });
  if (options.length === 0) return false;
  await page.click('radio', options[Math.floor(Math.random() * options.length)].name);
  return true;
}

/** Everyone plays until the results are there, and taps through every answer. */
async function play(pages, beforeEach = async () => {}) {
  const end = Date.now() + 120_000;
  const isDone = async () => {
    for (const page of pages) if (!(await page.text()).includes('Back to the start')) return false;
    return true;
  };
  while (!(await isDone().catch(() => false))) {
    assert(Date.now() < end, 'The game did not end in time.');
    await beforeEach();
    for (const page of pages) {
      await page.skipReveal().catch(() => undefined);
      let controls = await page.controls().catch(() => []);
      const moved = await choose(page, controls).catch(() => false);
      if (moved || controls.some(({ name }) => name === 'Turn the dial')) {
        controls = await page.controls().catch(() => []);
      }
      const move = MOVES.find((wanted) =>
        controls.some(
          ({ name, enabled, role }) => role === 'button' && enabled && fits(name, wanted),
        ),
      );
      if (!move) continue;
      // The round may have moved on since we looked.
      await page.click('button', move).catch(async (error) => {
        if (await page.has('button', move)) throw error;
      });
    }
    await sleep(30);
  }
}

async function chooseGame(host, mode, group = 'On your own') {
  await host.click('button', 'Change the game');
  await host.click('radio', group);
  await host.click('radio', mode);
}

/** With one team game there is nothing left to choose after the group. */
async function chooseTeamGame(host, mode) {
  await host.click('button', 'Change the game');
  await host.click('radio', 'Two teams');
  if (await host.has('radio', mode)) await host.click('radio', mode);
}

/** The player who may place the first song, and a teammate. */
async function whoDecides(pages) {
  let captain;
  await pages[0].until('who decides', async () => {
    for (const page of pages) if (/Your turn/.test(await page.text())) captain = page;
    return captain;
  });
  let helper;
  await captain.until('a teammate who can help', async () => {
    for (const page of pages) {
      if (page !== captain && (await page.has('radio', /^(Before|After)/))) helper = page;
    }
    return helper;
  });
  return { captain, helper };
}

let server;
/** Guests use the address on the network, which browsers do not treat as a secure page. */
let guestOrigin;
let browser;
const pages = [];
const open = async (name, size = PHONE) => {
  const page = await browser.newPage(name, size);
  pages.push(page);
  return page;
};

/** Read from what a screen reader hears. */
const roomCode = (page) =>
  page.evaluate(
    `document.querySelector('[aria-label^="Room code"]').getAttribute('aria-label').replace(/^.*: |, /g, '')`,
  );

async function joinRoom(page, code, name) {
  await page.open(`${guestOrigin}/join/${code}`);
  await page.fill('Your name', name);
  await page.click('button', 'Join');
}

/** Plays the part of the phone app, because only that can play music. */
async function joinWithPhone(code, name) {
  const socket = new WebSocket(`${server.origin.replace('http', 'ws')}/ws`);
  const messages = [];
  let check = () => undefined;
  socket.onmessage = ({ data }) => {
    messages.push(JSON.parse(data));
    check();
  };
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const send = (message) => socket.send(JSON.stringify(message));
  send({ type: 'join', code, name, canPlayMusic: true });
  return {
    send,
    close: () => socket.close(),
    next: (fits) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${name} heard nothing.`)), 10_000);
        check = () => {
          const found = messages.find(fits);
          if (!found) return;
          clearTimeout(timer);
          resolve(found);
        };
        check();
      }),
  };
}

async function party() {
  const host = await open('Anna');
  step('Anna opens a room');
  await host.open(`${server.origin}/host`);
  await host.see('You get a code to share');
  await shoot(host, 'host');
  await host.fill('Your name', 'Anna');
  await host.click('button', 'Open the room');
  await host.see('Just you so far');
  assert.equal(await host.path(), '/party');
  const code = await roomCode(host);
  assert.match(code, /^[A-Z]{4}$/);
  await host.see(guestOrigin.replace('http://', ''));
  assert(!(await host.has('button', 'Start the game')), 'One player cannot start.');
  await shoot(host, 'lobby-alone');

  step('Bram and Kim join by link');
  const bram = await open('Bram');
  await bram.open(`${guestOrigin}/join/${code}`);
  await bram.see('invited');
  await shoot(bram, 'join-link');
  await bram.fill('Your name', 'anna');
  await bram.click('button', 'Join');
  await bram.see('Someone here already has this name');
  await shoot(bram, 'name-taken');
  await bram.fill('Your name', 'Bram');
  await bram.click('button', 'Join');
  await host.see('Bram is in!');
  await bram.click('button', 'Copy link');
  await bram.see('Link copied');
  const kim = await open('Kim');
  await joinRoom(kim, code, 'Kim');
  await host.see('3 players in');
  await shoot(host, 'lobby-host');
  await shoot(bram, 'lobby-guest');

  step('A wrong code is explained');
  const zoe = await open('Zoë');
  await zoe.open(`${server.origin}/join`);
  await zoe.see('Room code');
  await shoot(zoe, 'join');
  await zoe.fill('Room code', code === 'ZZZZ' ? 'YYYY' : 'zzzz');
  await zoe.fill('Your name', 'Zoë');
  await zoe.click('button', 'Join');
  await zoe.see('isn’t here');
  await shoot(zoe, 'room-not-found');

  step('Closest year, to the end');
  await chooseGame(host, 'Closest year');
  for (let rounds = 10; rounds > ROUNDS; rounds -= 1) await host.click('button', 'Rounds: less');
  await shoot(host, 'lobby-settings');
  await host.click('button', 'Done');
  await bram.see(`${ROUNDS} rounds`);
  await host.click('button', 'Start the game');
  await bram.see(/Which year/);
  await shoot(bram, 'game-year');

  step('Zoë comes in late and watches');
  await joinRoom(zoe, code, 'Zoë');
  await zoe.see('You play from the next one');
  await shoot(zoe, 'waiting');

  const everyone = [host, bram, kim];
  let reloaded = false;
  await play(everyone, async () => {
    if (reloaded || !/3 of 5/.test(await kim.text())) return;
    reloaded = true;
    step('Kim reloads in round 3 and is straight back');
    await kim.reload();
    await kim.see(/3 of 5/);
    assert.equal(await kim.path(), '/party');
    assert(!(await kim.evaluate('location.href')).includes('?'), 'Nothing secret in the address.');
  });
  assert(reloaded, 'Kim never reloaded.');
  // They all guessed the same years, so not even the encores could decide it.
  await host.see('Still level after 3 encores.');
  await shoot(host, 'results');
  await zoe.see('won this one');

  step('Again, now Timeline with a bet');
  await host.click('button', 'Play again');
  await host.see('4 players in');
  await zoe.see('Zoë');
  await host.until('the crowns of the winners', () => host.has('button', /^Bram, .*won 1 game/));
  await shoot(host, 'lobby-wins');
  await chooseGame(host, 'Timeline');
  while (await host.has('button', 'Records to win: less')) {
    await host.click('button', 'Records to win: less');
  }
  await host.click('button', 'Done');
  await host.click('button', 'Start the game');
  const four = [...everyone, zoe];
  await host.see(/(does it go|do you think)/);
  let active;
  await host.until('whose turn it is', async () => {
    for (const page of four) if (await page.has('radio', /^(Before|After|Between)/)) active = page;
    return active;
  });
  await active.click('radio', /^After/);
  await shoot(active, 'game-timeline');
  await active.click('button', 'Place it here');
  const [bettor, ...others] = four.filter((page) => page !== active);
  await bettor.click('radio', /^Before/);
  await shoot(bettor, 'game-bet');
  await bettor.click('button', 'Bet 1 token');
  await others[0].see(bettor.name);
  // With only two gaps there is nothing left to bet on, and the answer comes at once.
  for (const page of others)
    if (await page.has('button', 'Pass')) await page.click('button', 'Pass');
  const reveal = /^Reveal/;
  await host.until('the answer', async () => {
    for (const page of four) await page.skipReveal();
    if (await host.has('button', reveal)) await host.click('button', reveal);
    return (await host.has('button', 'Next song')) || (await active.has('button', 'Next song'));
  });
  await bettor.see(/Bet on/);
  await shoot(bettor, 'game-answer');

  step('Bram opens a second tab, then takes the game back');
  const secret = await bram.evaluate(`JSON.stringify(sessionStorage)`);
  const second = await bram.duplicate();
  pages.push(second);
  await second.open(`${guestOrigin}/join`);
  await second.see('Room code');
  await second.evaluate(`Object.assign(sessionStorage, ${secret}); location.assign('/party')`);
  await bram.see('another tab');
  await shoot(bram, 'other-tab');
  await second.see(/song 1/i);
  await bram.click('button', 'Play here instead');
  await second.see('another tab');
  await bram.see(/song 1/i);

  step('Timeline, to the end');
  await play(four);
  await host.see('First to 3 records.');
  await shoot(host, 'results-timeline');
  await host.click('button', 'Play again');
  await bram.see('4 players in');

  step('Whose song? asks for favourites');
  await chooseGame(host, 'Whose song?');
  while (await host.has('button', 'Rounds: less')) await host.click('button', 'Rounds: less');
  await host.click('button', 'Done');
  await bram.see('Waiting for favourites from');
  for (const [person, page] of four.entries()) {
    await page.click('button', 'Pick my favourites');
    await page.see('0 of 10');
    if (page === bram) await shoot(bram, 'favourites');
    for (let song = 1; song <= 3; song += 1) {
      await page.click('button', /^Add /, { index: person * 3 });
      await page.see(`${song} of 10`);
    }
    await page.click('button', 'Close');
  }
  await host.see('3 picks');
  await shoot(bram, 'lobby-whose');

  step('Whose song?, to the end');
  await host.click('button', 'Start the game');
  await bram.see('Whose');
  await play(four);
  await host.see(/after 5 rounds|encore/);
  await shoot(host, 'results-whose');
  await host.see('Tonight:');
  await host.click('button', 'Play again');
  await bram.see('4 players in');

  step('Anna stops the game and removes Kim');
  await chooseGame(host, 'Timeline');
  await host.click('button', 'Done');
  await host.click('button', 'Start the game');
  await kim.see(/song 1/i);
  await host.click('button', 'Scores and more');
  await host.click('button', 'Leave the game');
  await host.click('button', 'Leave');
  await host.see('And the others?');
  await host.click('button', 'Stop the game for everyone');
  await host.see('4 players in');
  await host.click('button', /^Kim/);
  await shoot(host, 'lobby-player');
  await host.click('button', 'Remove Kim');
  await kim.see('no longer in room');
  await shoot(kim, 'removed');

  step('A phone with music joins, has trouble, and everybody can see why');
  const phone = await joinWithPhone(code, 'Piet');
  await host.see('Piet’s phone plays the music');
  await chooseGame(host, 'Closest year');
  await host.click('button', 'Done');
  await shoot(host, 'lobby-music');
  await host.click('button', 'Start the game');
  const song = await phone.next(({ type, command }) => type === 'playback' && command === 'play');
  assert.match(song.uri, /^spotify:track:/);
  phone.send({ type: 'jukeboxStatus', round: song.round, status: 'failed', problem: 'notPremium' });
  await bram.see('The Spotify account on Piet’s phone has no Premium');
  await shoot(host, 'music-trouble');
  await host.click('button', 'Choose another phone');
  await host.see('Who plays the music?');
  await shoot(host, 'music-choice');
  await host.click('radio', 'Play without music from the app');
  await phone.next(({ type, command }) => type === 'playback' && command === 'stop');
  await bram.until('the end of the trouble', async () => !(await bram.text()).includes('No music'));
  phone.close();

  step('Zoë leaves');
  await host.click('button', 'Scores and more');
  await host.click('button', 'Leave the game');
  await host.click('button', 'Leave');
  await host.click('button', 'Stop the game for everyone');
  await zoe.see('players in');
  await zoe.click('button', 'Leave the room');
  await zoe.see('you can always come back');
  await shoot(zoe, 'leave');
  await zoe.click('button', 'Leave');
  await zoe.until('the start', async () => (await zoe.path()) === '/');
  await host.until('Zoë gone', async () => !(await host.has('button', /^Zoë/)));

  const secrets = await host.evaluate(`JSON.parse(sessionStorage['multi-hits/seat/v1']).secret`);
  assert(!server.output().includes(secrets), 'The server logged a secret.');
  return { host, bram, zoe };
}

/** The games for teams, in a room of their own next to the other party. */
async function teamParty() {
  step('Ada opens a room for two teams of two');
  const host = await open('Ada');
  await host.open(`${server.origin}/host`);
  await host.fill('Your name', 'Ada');
  await host.click('button', 'Open the room');
  await host.see('Just you so far');
  const code = await roomCode(host);
  const four = [host];
  for (const name of ['Ben', 'Cleo', 'Dirk']) {
    const page = await open(name);
    await joinRoom(page, code, name);
    four.push(page);
  }
  const ben = four[1];
  await host.see('4 players in');

  step('Team Timeline: Ben switches sides, a teammate advises, and they play to the end');
  await chooseTeamGame(host, 'Team Timeline');
  while (await host.has('button', 'Records to win: less')) {
    await host.click('button', 'Records to win: less');
  }
  await host.click('button', 'Done');
  await ben.see('The teams');
  const [from, to] = (await ben.has('button', 'Move Ben to B-side')) ? 'AB' : 'BA';
  await ben.click('button', `Move Ben to ${to}-side`);
  await host.until('Ben on the other side', () => host.has('button', `Move Ben to ${from}-side`));
  assert(!(await ben.has('button', /^Move Ada/)), 'Guests only move themselves.');
  // Two against two again, so everybody has a teammate.
  await host.click('button', 'Shuffle the teams');
  await host.until('equal teams', async () => {
    const moves = await host.controls();
    return moves.filter(({ name }) => /^Move .* to B-side$/.test(name)).length === 2;
  });
  await shoot(host, 'lobby-teams');
  await host.click('button', 'Start the game');
  const { captain, helper } = await whoDecides(four);
  await helper.click('radio', /^After/);
  await captain.until('the advice', () =>
    captain.has('radio', new RegExp(`${helper.name} would say this`)),
  );
  await shoot(helper, 'team-advice');
  await shoot(captain, 'team-captain');
  await play(four);
  await host.see('First to 3 records.');
  await shoot(host, 'results-teams');
  await host.click('button', 'Play again');
  await ben.see('4 players in');

  step('Tug of war, to the end');
  await chooseTeamGame(host, 'Tug of war');
  while (await host.has('button', 'Rounds at most: less')) {
    await host.click('button', 'Rounds at most: less');
  }
  await host.click('button', 'Done');
  await host.click('button', 'Start the game');
  await ben.see(/Which year/);
  await shoot(ben, 'tug-question');
  // 1978, 1968, 1978 and 1988: whatever the teams are, the averages differ from most guesses.
  for (const [index, page] of four.entries()) {
    await page.click('button', index === 3 ? '10 years later' : '10 years earlier');
    if (index === 1) await page.click('button', '10 years earlier');
    if (index === 3) await page.click('button', '10 years earlier');
    await page.click('button', /^Lock in/);
  }
  await host.until('the answer', async () => {
    await host.skipReveal();
    return host.has('button', 'Next song');
  });
  await host.see('You 1978');
  await shoot(host, 'tug-answer');
  await play(four);
  await host.see(/over the line|on the rope|level/i);
  await shoot(host, 'results-tug');
  await host.click('button', 'Play again');
  await ben.see('4 players in');

  step('Prove it: a suggestion, a bid and a proof, and then to the end');
  await chooseTeamGame(host, 'Prove it');
  while (await host.has('button', 'Rounds: less')) await host.click('button', 'Rounds: less');
  await host.click('button', 'Done');
  await host.click('button', 'Start the game');
  const holding = async (label) => {
    let found;
    await host.until(label, async () => {
      for (const page of four) if (await page.has('button', label)) found = page;
      return found;
    });
    return found;
  };
  const adviser = await holding('Suggest it');
  const opener = await holding('Open the bidding');
  await adviser.click('button', 'Suggest it');
  await opener.see(`${adviser.name}: Within 5 years`);
  await shoot(opener, 'prove-bid');
  await opener.click('button', 'Open the bidding');
  const doubter = await holding('Outbid');
  await shoot(doubter, 'prove-outbid');
  await doubter.click('button', 'Prove it!');
  await opener.see('Turn the dial');
  await shoot(opener, 'prove-proof');
  await opener.click('button', '10 years earlier');
  await opener.click('button', /^Lock in/);
  await opener.until('the answer', async () => {
    await opener.skipReveal();
    return /Proven!|Busted!/.test(await opener.text());
  });
  await shoot(opener, 'prove-answer');
  await play(four);
  await host.see(/after 5 rounds|encore/);
  await shoot(host, 'results-prove');
  await host.click('button', 'Play again');
  await ben.see('4 players in');
}

async function outage({ host, bram, zoe }) {
  step('The server stops, and comes back without the room');
  const { port } = server;
  // Refused connections are errors to the browser, and exactly what we are after here.
  const before = new Map(pages.map((page) => [page, page.problems.length]));
  await server.stop();
  await bram.see('Connection lost');
  await shoot(bram, 'reconnecting');
  await zoe.open('about:blank');
  server = await startServer(port);
  await bram.see('has closed', 20_000);
  await host.see('has closed', 20_000);
  await shoot(bram, 'room-gone');
  for (const [page, count] of before) {
    page.problems = page.problems.filter(
      (problem, index) => index < count || !/WebSocket|ERR_CONNECTION|ERR_EMPTY/.test(problem),
    );
  }

  step('Nobody answers a newcomer');
  await zoe.open(`${server.origin}/join/ABCD`);
  await zoe.see('invited');
  await server.stop();
  const known = zoe.problems.length;
  await zoe.fill('Your name', 'Zoë');
  await zoe.click('button', 'Join');
  await zoe.see('Things to check');
  await shoot(zoe, 'unreachable');
  zoe.problems.length = known;
}

if (SHOTS) await mkdir(SHOTS, { recursive: true });
try {
  server = await startServer();
  browser = await startBrowser();
  const addresses = await (await fetch(`${server.origin}/api/addresses`)).json();
  guestOrigin = addresses.origins[0] ?? server.origin;
  const [first] = await Promise.all([party(), teamParty()]);
  await outage(first);
  const problems = pages.flatMap(({ name, problems: all }) =>
    all.map((text) => `${name}: ${text}`),
  );
  assert.deepEqual(problems, [], 'There were errors in the console.');
  console.log('The party was a success.');
} catch (error) {
  if (SHOTS) {
    for (const page of pages) {
      await page.screenshot(join(SHOTS, `failed-${page.name}.png`)).catch(() => undefined);
    }
  }
  console.error(error);
  for (const { name, problems } of pages) for (const text of problems) console.error(name, text);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.stop();
}
// Helper processes of Chrome can keep a pipe open.
process.exit();
