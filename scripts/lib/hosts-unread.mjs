// Recovery on the live route against the stand-in Barkpark. The failed page has no .app,
// so navigate directly and wait for the heading to be focused after hydration.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export async function hostsUnread({check, ev, open, base, until, stub, page, leave}) {
  const runs = spawnSync(process.execPath, ['--test', fileURLToPath(new URL('../chat-load.test.mjs', import.meta.url))], {encoding: 'utf8', timeout: 10_000});
  check('the loadChat handler separates access and configuration failures from retryable reads', runs.status === 0, runs.status === 0 ? undefined : runs.stdout + runs.stderr);

  const look = () => ev(() => {
    const main = document.querySelector('.load-failed');
    const heading = main?.querySelector('h1');
    const button = main?.querySelector('button');
    const status = main?.querySelector('[role=status]');
    const focus = document.activeElement;
    return {
      line: main?.textContent ?? null,
      button: button?.textContent ?? null,
      busy: button?.getAttribute('aria-disabled') === 'true',
      sameButton: !!button && button === window.retryButton,
      buttonBlurred: window.retryButtonBlurred ?? false,
      sameStatus: !!status && status === window.retryStatus,
      polite: status?.getAttribute('aria-live') === 'polite',
      status: status?.textContent ?? null,
      headingFocus: !!heading && focus === heading,
      buttonFocus: !!button && focus === button,
      emptyFocus: !!focus?.matches('.load-empty-check'),
      promptFocus: !!focus?.matches('.prompt'),
      framework: /Something went wrong/.test(document.body.innerText),
    };
  });
  const press = async (key, windowsVirtualKeyCode) => {
    const event = {key, code: key, windowsVirtualKeyCode};
    // Enter's keyDown carries its text, as behaviour.mjs's key() does: without it Chrome makes no keypress and a
    // focused button is never pressed (Tab moves focus on the keyDown alone).
    await page.send('Input.dispatchKeyEvent', {...event, type: 'keyDown', ...(key === 'Enter' && {text: '\r'})});
    await page.send('Input.dispatchKeyEvent', {...event, type: 'keyUp'});
  };
  const fail = async (status = 503) => {
    stub.failHosts = status;
    await ev(() => { window.leavingChatLoadTest = true; });
    await leave(() => page.send('Page.navigate', {url: `${base}/`}));
    await until(async () => await ev(() => !window.leavingChatLoadTest) && (await look()).headingFocus, 15_000, 'the focused error heading');
  };
  const tabToRetry = async () => {
    await press('Tab', 9);
    await until(async () => (await look()).buttonFocus, 3000, 'the focused Check again button');
  };
  const rememberRetry = () => ev(() => {
    window.retryButton = document.querySelector('.load-failed button');
    window.retryStatus = document.querySelector('.load-failed [role=status]');
    window.retryButtonBlurred = false;
    window.retryButton.addEventListener('blur', () => { window.retryButtonBlurred = true; });
  });
  const whenBusy = () => until(async () => (await look()).busy, 5000, 'the pending Check again request');
  const hosts = stub.hosts;
  try {
    await page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 0, mobile: false});
    await fail(401);
    const auth = await look();
    const steps = auth.line?.includes('Sign in to Barkpark again or renew the server token. Then restart the BarkBot server and reload this page.');
    check('a 401 explains how to renew access, restart the BarkBot server and reload the page in order',
      auth.headingFocus && auth.button === null && steps, {headingFocus: auth.headingFocus, noRetry: auth.button === null, steps});

    await fail();
    await tabToRetry();
    const down = await look();
    check('a failed computer list shows a focused route error and a keyboard-reachable Check again action', down.buttonFocus && down.button === 'Check again' && /Barkpark could not be read/.test(down.line) && !down.framework, down);

    const themes = await ev(() => {
      const root = document.documentElement;
      const original = root.dataset.theme;
      const main = document.querySelector('.load-failed');
      const button = main.querySelector('button');
      const [note] = main.querySelectorAll('p');
      const rgb = (color) => color.match(/[\d.]+/g).map(Number);
      const contrast = (fg, bg) => {
        const [r, g, b, a = 1] = rgb(fg);
        const luminance = (channels) => channels.map((value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        }).reduce((l, c, i) => l + c * [0.2126, 0.7152, 0.0722][i], 0);
        const base = rgb(bg);
        const face = luminance([r, g, b].map((c, i) => c * a + base[i] * (1 - a)));
        const back = luminance(base);
        return (Math.max(face, back) + 0.05) / (Math.min(face, back) + 0.05);
      };
      const read = (theme) => {
        root.dataset.theme = theme;
        const bg = getComputedStyle(document.body).backgroundColor;
        const b = getComputedStyle(button);
        const box = button.getBoundingClientRect();
        const face = b.backgroundColor === 'rgba(0, 0, 0, 0)' ? bg : b.backgroundColor;
        return {
          width: innerWidth, fits: root.scrollWidth <= innerWidth && box.left >= 5 && box.right + 5 <= innerWidth, buttonHeight: box.height,
          heading: contrast(getComputedStyle(main.querySelector('h1')).color, bg),
          text: contrast(getComputedStyle(note).color, bg), button: contrast(b.color, face),
          border: contrast(b.borderTopColor, bg), ring: contrast(b.outlineColor, bg), outline: b.outlineStyle,
        };
      };
      try { return ['light', 'dark'].map(read); }
      finally {
        if (original === undefined) delete root.dataset.theme;
        else root.dataset.theme = original;
      }
    });
    check('at 390px in both themes the loaded error fits, text reaches 4.5:1, and the button edge and focus ring reach 3:1',
      themes.every((m) => m.width === 390 && m.fits && m.buttonHeight >= 44 && Math.min(m.heading, m.text, m.button) >= 4.5 &&
        Math.min(m.border, m.ring) >= 3 && m.outline === 'solid'), themes);

    await rememberRetry();
    for (let i = 0; i < 2; i++) {
      const reads = stub.hostReads;
      const held = Promise.withResolvers();
      stub.holdHosts = held.promise;
      try {
        await ev(() => {
          window.retryButton.click();
          window.retryButton.click();
        });
        await until(() => stub.hostReads > reads, 5000, 'the held computer list read');
        await whenBusy();
        const pending = await look();
        check('while the computer list is held, the original Check again keeps focus and the live region stays polite',
          pending.sameButton && pending.buttonFocus && !pending.buttonBlurred &&
          pending.sameStatus && pending.polite && pending.status === 'Checking Barkpark…', pending);
      } finally {
        stub.holdHosts = null;
        held.resolve();
      }
      await until(async () => !(await look()).busy, 5000, 'the failed check to finish');
      const after = await look();
      check('one failed check keeps focus and publishes its result in the original polite live region',
        stub.hostReads - reads === 1 && after.sameButton && after.buttonFocus && !after.buttonBlurred &&
        after.sameStatus && after.polite && after.status === 'Barkpark is still unavailable.', after);
    }

    // Move to the heading before the response. The heading survives the new failure and should
    // keep focus while the existing live region picks up the changed explanation.
    const refused = Promise.withResolvers();
    stub.holdHosts = refused.promise;
    stub.failHosts = 403;
    try {
      await press('Enter', 13);
      await whenBusy();
      await ev(() => document.querySelector('.load-failed h1').focus());
    } finally {
      stub.holdHosts = null;
      refused.resolve();
    }
    await until(async () => (await look()).button === null, 5000, 'the access failure');
    const forbidden = await look();
    check('a 503 followed by a 403 keeps the focused heading and announces the access denial in the same polite live region',
      forbidden.headingFocus && forbidden.sameStatus && forbidden.polite && /does not have permission/.test(forbidden.status ?? ''), forbidden);

    await fail();
    await tabToRetry();
    stub.failHosts = false;
    await ev(() => {
      const fetch = window.fetch;
      window.settingsCalls = 0;
      window.fetch = (url, init) => {
        // The Settings server function takes no payload. The bot list and Voice each pass one.
        if (init?.method === 'GET' && init.headers?.get('x-tsr-serverFn') === 'true' && !new URL(url, location.href).search) {
          window.settingsCalls++;
          if (window.settingsCalls === 1) return Promise.reject(new TypeError('Settings request lost its connection'));
          return new Promise((resolve) => { window.answerSettings = () => resolve(fetch(url, init)); });
        }
        return fetch(url, init);
      };
    });
    await press('Enter', 13);
    await until(async () => await ev(() => window.settingsCalls === 1) && !(await look()).busy, 10_000, 'the failed Settings request');
    const settingsFailure = await look();
    check('a Settings transport failure keeps the retry action available',
      settingsFailure.button === 'Check again' && !settingsFailure.framework, settingsFailure);
    await ev(() => document.querySelector('.load-failed button').focus());
    await rememberRetry();
    await press('Enter', 13);
    await until(() => ev(() => typeof window.answerSettings === 'function'), 10_000, 'the held Settings retry');
    const settingsPending = await look();
    await ev(() => window.answerSettings());
    await until(() => ev(() => !!document.querySelector('.app .prompt')), 15_000, 'the bot after Settings recovers');
    const settingsRecovered = await look();
    check('the retry after a Settings transport failure keeps the exact button focused while loading and hands focus to Prompt on success',
      settingsPending.sameButton && settingsPending.buttonFocus && !settingsPending.buttonBlurred && settingsPending.busy &&
      settingsPending.sameStatus && settingsPending.polite && settingsRecovered.promptFocus, {settingsPending, settingsRecovered});

    await open(`${base}/`);
    await ev(() => {
      const input = document.querySelector('.composer-wrap input[type=file]');
      const pick = new DataTransfer();
      pick.items.add(new File(['an attachment without draft words'], 'retry-note.txt', {type: 'text/plain'}));
      input.files = pick.files;
      input.dispatchEvent(new Event('change', {bubbles: true}));
    });
    await until(() => ev(() => [...Object.keys(localStorage)].some((key) => key.startsWith('barkbot.waiting.'))), 5000, 'the attachment written to IndexedDB');
    await fail();
    await tabToRetry();
    // Every read of what waits is held, however many the page makes at once; let go, all of them answer, and so does any later one.
    await ev(() => {
      const get = IDBObjectStore.prototype.get, reads = window.heldReads = [];
      let held = true;
      window.restoreAttachment = () => { held = false; reads.splice(0).forEach((answer) => answer()); };
      IDBObjectStore.prototype.get = function (...args) {
        const request = get.apply(this, args);
        if (this.name !== 'waiting') return request;
        const asked = {get result() { return request.result; }};
        request.onsuccess = () => (held ? void reads.push(() => asked.onsuccess()) : asked.onsuccess());
        request.onerror = () => asked.onerror();
        return asked;
      };
    });
    stub.failHosts = false;
    await press('Enter', 13);
    await until(() => ev(() => !!document.querySelector('.app .prompt') && window.heldReads?.length > 0), 15_000, 'the Prompt with its saved attachment held back');
    const beforeAttachment = await ev(() => {
      window.recoveredPrompt = document.querySelector('.app .prompt');
      const focused = document.activeElement === window.recoveredPrompt, early = !!document.querySelector('.composer-attachments [aria-label="retry-note.txt"]');
      window.restoreAttachment();
      return focused && !early;
    });
    await until(() => ev(() => !!document.querySelector('.composer-attachments [aria-label="retry-note.txt"]')), 5000, 'the restored attachment');
    const attachment = await ev(() => {
      const prompt = document.querySelector('.app .prompt');
      return {samePrompt: prompt === window.recoveredPrompt, focused: document.activeElement === prompt, words: prompt.innerText.trim()};
    });
    check('restoring an attachment without draft words keeps the exact Prompt focused after retry',
      beforeAttachment && attachment.samePrompt && attachment.focused && attachment.words === '', {beforeAttachment, attachment});

    await fail();
    await tabToRetry();
    stub.hosts = [];
    stub.failHosts = false;
    await press('Enter', 13);
    await until(async () => (await look()).emptyFocus, 15_000, 'the focused Check again in the no-computer state');
    const empty = await look();
    const text = await ev(() => document.querySelector('.chat-note')?.textContent);
    check('a successful but empty computer list shows the enrollment instructions and hands focus to its action',
      empty.emptyFocus && empty.line === null && /has no computer yet/.test(text), {empty, text});

    await missingSetup().catch(() => check('the setup panel checks ran to their end', false));
  } catch (e) {
    check('the failed-hosts checks ran to their end', false, String(e));
  } finally {
    stub.failHosts = false;
    stub.holdHosts = null;
    stub.hosts = hosts;
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/`);
  }

  // The dev server already has a connection. Mount its real panel with the reason tested
  // in the fresh process, holding each reply until we have read the status.
  async function missingSetup() {
    await open(`${base}/gate/oracle-turn-1040`);
    await ev(async () => {
      const src = await (await fetch('/src/gate/behaviour.tsx')).text();
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const {jsxDEV} = await dep('react_jsx-dev-runtime'), {createRoot} = await dep('react-dom_client');
      const {ChatLoadFailure} = await import('/src/components/ChatLoadFailure.tsx');
      const mount = document.createElement('div');
      document.body.replaceChildren(mount);
      const root = createRoot(mount);
      window.setupChecks = 0;
      const onRetry = () => new Promise((resolve) => {
        window.setupChecks++;
        window.answerSetup = (reason) => { draw(reason); resolve(); };
      });
      const draw = (failure) => root.render(jsxDEV(ChatLoadFailure, {failure, onRetry}));
      draw('not-set-up');
    });
    await until(async () => (await look()).headingFocus, 5000, 'the setup heading');
    const guidance = 'BarkBot needs a Barkpark connection. Sign in with bp on the computer running the BarkBot server, then check again. If you use .env, check its settings and restart the server first.';
    const explainsSetup = ({line, button, status}) => line === `Could not load your bots${guidance}${button}${status}`;
    const setup = await look();
    check('missing setup explains where to sign in and offers Check again without claiming an outage',
      explainsSetup(setup) && setup.button === 'Check again' && setup.status === '');
    if (!setup.button) return;
    await tabToRetry();
    await rememberRetry();
    await ev(() => { window.retryButton.click(); window.retryButton.click(); });
    await whenBusy();
    const checking = await look();
    check('one setup check keeps focus and announces progress in the same polite status',
      explainsSetup(checking) && checking.buttonFocus && checking.sameButton && !checking.buttonBlurred &&
      checking.button === 'Checking setup…' && checking.sameStatus && checking.polite &&
      checking.status === 'Checking setup…' && await ev(() => window.setupChecks === 1));
    await ev(() => window.answerSetup('not-set-up'));
    await until(async () => !(await look()).busy, 5000, 'the repeated setup result');
    const still = await look();
    check('Check again still explains sign-in when setup is incomplete',
      explainsSetup(still) && still.sameButton && still.buttonFocus && !still.buttonBlurred && still.button === 'Check again' &&
      still.sameStatus && still.polite && still.status === 'BarkBot still needs a Barkpark connection.');
    await press('Enter', 13);
    await whenBusy();
    await ev(() => window.answerSetup('unavailable'));
    await until(async () => !(await look()).busy, 5000, 'the new outage result');
    const changed = await look();
    check('a later outage replaces the setup advice and retry result',
      changed.sameStatus && changed.polite && changed.status === 'Barkpark is still unavailable.' &&
      changed.line.includes('Barkpark could not be read') && !changed.line.includes(guidance));
  }
}
