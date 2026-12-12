// Recovery on the live route against the stand-in Barkpark. The failed page has no .app,
// so navigate directly and wait for the heading to be focused after hydration.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export async function hostsUnread({check, ev, base, until, stub, page}) {
  const runs = spawnSync(process.execPath, ['--test', fileURLToPath(new URL('../chat-load.test.mjs', import.meta.url))], {encoding: 'utf8', timeout: 10_000});
  check('the loadChat handler separates access and configuration failures from retryable reads', runs.status === 0, runs.status === 0 ? undefined : runs.stdout + runs.stderr);

  const look = () => ev(() => {
    const main = document.querySelector('.load-failed');
    const heading = main?.querySelector('h1');
    const button = main?.querySelector('button');
    const focus = document.activeElement;
    return {
      line: main?.textContent ?? null,
      button: button?.textContent ?? null,
      busy: button?.getAttribute('aria-disabled') === 'true',
      headingFocus: !!heading && focus === heading,
      buttonFocus: !!button && focus === button,
      emptyFocus: !!focus?.matches('.load-empty-check'),
      promptFocus: !!focus?.matches('.prompt'),
      framework: /Something went wrong/.test(document.body.innerText),
    };
  });
  const press = async (key, windowsVirtualKeyCode) => {
    const event = {key, code: key, windowsVirtualKeyCode};
    await page.send('Input.dispatchKeyEvent', {...event, type: 'keyDown'});
    await page.send('Input.dispatchKeyEvent', {...event, type: 'keyUp'});
  };
  const fail = async () => {
    stub.failHosts = true;
    await page.send('Page.navigate', {url: `${base}/`});
    await until(async () => (await look()).headingFocus, 15_000, 'the focused error heading');
    await press('Tab', 9);
    await until(async () => (await look()).buttonFocus, 3000, 'the focused Check again button');
  };
  const hosts = stub.hosts;
  try {
    await page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 0, mobile: false});
    await fail();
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

    await ev(() => {
      const status = document.querySelector('.load-failed [role=status]');
      window.chatLoadSaid = [];
      new MutationObserver(() => {
        if (status.textContent) window.chatLoadSaid.push(status.textContent);
      }).observe(status, {childList: true, subtree: true});
    });
    const reads = stub.hostReads;
    for (let i = 1; i <= 2; i++) {
      await ev(() => {
        const button = document.querySelector('.load-failed button');
        button.click();
        button.click();
      });
      await until(() => ev((n) => window.chatLoadSaid.length >= n, i), 5000, `announcement ${i}`);
    }
    const said = await ev(() => window.chatLoadSaid);
    const held = await look();
    check('each failed check is single-flight, keeps focus on Check again, and announces one fresh status even when the words repeat',
      stub.hostReads - reads === 2 && held.buttonFocus && !held.busy && said.length === 2 &&
      said.every((text) => text === 'Barkpark is still unavailable.'), {reads: stub.hostReads - reads, held, said});

    stub.failHosts = false;
    await press('Enter', 13);
    await until(async () => (await look()).promptFocus, 15_000, 'the focused bot Prompt after Check again');
    const up = await look();
    check('when the computer list recovers, Enter opens the bot and hands focus to Prompt', up.promptFocus && up.line === null && !up.framework, up);

    await fail();
    stub.hosts = [];
    stub.failHosts = false;
    await press('Enter', 13);
    await until(async () => (await look()).emptyFocus, 15_000, 'the focused Check again in the no-computer state');
    const empty = await look();
    const text = await ev(() => document.querySelector('.chat-note')?.textContent);
    check('a successful but empty computer list shows the enrollment instructions and hands focus to its action',
      empty.emptyFocus && empty.line === null && /has no computer yet/.test(text), {empty, text});
  } catch (e) {
    check('the failed-hosts checks ran to their end', false, String(e));
  } finally {
    stub.failHosts = false;
    stub.hosts = hosts;
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Page.navigate', {url: `${base}/`});
    await until(() => ev(() => !!document.querySelector('.app .prompt')), 15_000, 'the restored bot');
  }
}
