// A small driver for headless Chrome, over the DevTools protocol and Node's own WebSocket.
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WAIT_MS = 10_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function startBrowser() {
  const profile = await mkdtemp(join(process.env.E2E_TMP ?? tmpdir(), 'multi-hits-chrome-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      '--hide-scrollbars',
      // Players that are not in front must keep playing.
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const exited = new Promise((resolve) => chrome.once('exit', resolve));
  const address = await new Promise((resolve, reject) => {
    let output = '';
    chrome.once('error', reject);
    chrome.once('exit', () => reject(new Error(`Chrome stopped.\n${output}`)));
    chrome.stderr.on('data', (data) => {
      output += data;
      const match = /ws:\/\/\S+/.exec(output);
      if (match) resolve(match[0]);
    });
  });

  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('Chrome does not answer.'));
  });
  let lastId = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id === undefined) {
      listeners.get(message.sessionId)?.(message);
      return;
    }
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      waiting.set(++lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
    });

  return {
    /** Every page is another person: nothing is shared between them. */
    async newPage(name, size) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', {
        url: 'about:blank',
        browserContextId,
        newWindow: true,
      });
      return attach(name, targetId, browserContextId, size);
    },
    async close() {
      // Chrome is often gone before it answers.
      void send('Browser.close').catch(() => undefined);
      const giveUp = setTimeout(() => chrome.kill('SIGKILL'), 5000);
      await exited;
      clearTimeout(giveUp);
      socket.close();
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };

  async function attach(name, targetId, browserContextId, size) {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(name, size, (method, params) => send(method, params, sessionId));
    listeners.set(sessionId, (message) => page.hear(message));
    page.duplicate = async () => {
      const { targetId: other } = await send('Target.createTarget', {
        url: 'about:blank',
        browserContextId,
        newWindow: true,
      });
      return attach(`${name} (second tab)`, other, browserContextId, size);
    };
    await page.start();
    return page;
  }
}

class Page {
  /** Console errors and exceptions so far. */
  problems = [];

  constructor(name, size, send) {
    this.name = name;
    this.size = size;
    this.send = send;
  }

  async start() {
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await this.resize(this.size);
  }

  hear({ method, params }) {
    if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      this.problems.push(exception?.description ?? text);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      this.problems.push(params.args.map((arg) => arg.value ?? arg.description).join(' '));
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      // Browsers ask for this by themselves when a page has no icon.
      if (params.entry.url?.endsWith('/favicon.ico')) return;
      this.problems.push(`${params.entry.text} ${params.entry.url ?? ''}`);
    }
  }

  resize({ width, height, scale = 1 }) {
    return this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: false,
    });
  }

  async open(url) {
    await this.send('Page.navigate', { url });
  }

  async reload() {
    await this.send('Page.reload');
  }

  async evaluate(code) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression: code,
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value;
  }

  /** Repeats until `check` gives something, and explains what is on screen when it never does. */
  async until(what, check, limit = WAIT_MS) {
    const end = Date.now() + limit;
    for (;;) {
      const found = await check().catch(() => undefined); // The page may just be reloading.
      if (found) return found;
      if (Date.now() > end) {
        const text = await this.text().catch(() => '(nothing)');
        throw new Error(`${this.name} never saw ${what}. On screen:\n${text}`);
      }
      await sleep(50);
    }
  }

  text() {
    return this.evaluate('document.body.innerText');
  }

  path() {
    return this.evaluate('location.pathname');
  }

  see(text, limit) {
    return this.until(
      `"${text}"`,
      async () => {
        const all = (await this.text()).replace(/\s+/g, ' ');
        return text instanceof RegExp ? text.test(all) : all.includes(text);
      },
      limit,
    );
  }

  /** The controls a person could use now, in reading order. */
  controls() {
    return this.evaluate(
      `(${listControls})().map(({ role, name, enabled }) => ({ role, name, enabled }))`,
    );
  }

  async has(role, name) {
    const controls = await this.controls();
    return controls.some(
      (control) => control.role === role && control.enabled && fits(control.name, name),
    );
  }

  async click(role, name, { index = 0 } = {}) {
    const point = await this.until(`${role} "${name}"`, () =>
      this.evaluate(
        `(${locate})(${listControls}, ${JSON.stringify(role)}, ${toSource(name)}, ${index})`,
      ),
    );
    const mouse = (type, buttons) =>
      this.send('Input.dispatchMouseEvent', {
        type,
        ...point,
        button: 'left',
        buttons,
        clickCount: 1,
      });
    await mouse('mouseMoved', 0);
    await mouse('mousePressed', 1);
    await mouse('mouseReleased', 0);
    await sleep(60);
  }

  /** Taps the screen while the answer is still coming. Does nothing at other times. */
  async skipReveal() {
    const isComing = `document.querySelector('[data-testid="skip-reveal"]') !== null`;
    if (!(await this.evaluate(isComing))) return;
    const point = { x: this.size.width / 2, y: this.size.height / 2 };
    const mouse = { ...point, button: 'left', clickCount: 1 };
    await this.send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed', buttons: 1 });
    await this.send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased', buttons: 0 });
  }

  async fill(label, text) {
    await this.until(`field "${label}"`, () =>
      this.evaluate(`(() => {
        const field = [...document.querySelectorAll('input')].find(
          (input) => input.getAttribute('aria-label')?.startsWith(${JSON.stringify(label)}),
        );
        field?.focus();
        field?.select();
        return Boolean(field);
      })()`),
    );
    await this.send('Input.insertText', { text });
  }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(file, Buffer.from(data, 'base64'));
  }
}

const toSource = (name) => (name instanceof RegExp ? String(name) : JSON.stringify(name));
const fits = (actual, wanted) =>
  wanted instanceof RegExp ? wanted.test(actual) : actual === wanted;

/** Runs in the page. */
function listControls() {
  return [...document.querySelectorAll('button, [role]')].flatMap((element) => {
    const role = element.getAttribute('role') ?? 'button';
    if (!['button', 'radio', 'checkbox', 'link'].includes(role)) return [];
    if (element.getClientRects().length === 0 || element.closest('[aria-hidden="true"]')) return [];
    const name = element.getAttribute('aria-label') ?? element.innerText.trim();
    const enabled = element.getAttribute('aria-disabled') !== 'true' && !element.disabled;
    return [{ element, role, name, enabled }];
  });
}

/** Runs in the page. Gives the middle of a control, once a person could really click there. */
function locate(list, role, name, index) {
  const found = list().filter(
    (control) =>
      control.role === role &&
      control.enabled &&
      (name instanceof RegExp ? name.test(control.name) : control.name === name),
  )[index];
  if (!found) return null;
  const { element } = found;
  const middle = () => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };
  const isOnTop = ({ x, y }) => element.contains(document.elementFromPoint(x, y));
  if (!isOnTop(middle())) element.scrollIntoView({ block: 'center', inline: 'center' });
  const point = middle();
  return isOnTop(point) ? point : null;
}
