// Three or four waiting files wrap to a second row inside the composer's box: each file card is half
// the row, and the row once scrolled sideways with its scrollbar hidden, a third file out of sight.
// Control: two files share one row at the same top. Run on the live page (behaviour.mjs).
export async function waitingRows({ check, precondition, ev, open, base, until, stub, page, wait }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const empty = await ev(() => document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])').length === 0);
  precondition('the composer has its file chooser and nothing waits in it', empty, { empty });
  if (!empty) return;
  const pick = (name) => ev((n) => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([`waiting ${n}\n`], n, { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, name);
  const seen = () => ev(() => {
    const box = document.querySelector('.composer')?.getBoundingClientRect();
    const cards = [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), left: r.left, right: r.right, bottom: r.bottom }; });
    return { box: box && { top: box.top, left: box.left, right: box.right, bottom: box.bottom }, cards };
  });
  // The box moves to its new height (app/src/components/boxMoves.ts): judged where it stops.
  const stands = () => until(() => ev(() => !document.querySelector('.composer').getAnimations().some((a) => a.playState === 'running')), 3000, 'the box to stand').catch(() => {});
  const inside = (s) => s.box && s.cards.every((c) => c.left >= s.box.left - 0.5 && c.right <= s.box.right + 0.5 && c.top >= s.box.top - 0.5 && c.bottom <= s.box.bottom + 0.5);
  await pick('one.txt'); await until(async () => (await seen()).cards.length === 1, 5000, 'the first card').catch(() => {});
  await pick('two.txt'); await until(async () => (await seen()).cards.length === 2, 5000, 'the second card').catch(() => {});
  await stands();
  const two = await seen();
  await pick('three.txt'); await until(async () => (await seen()).cards.length === 3, 5000, 'the third card').catch(() => {});
  await stands();
  const three = await seen();
  check('with three text files waiting, all three cards lie inside the composer\'s box and the third is on a second row; control: with two they share one row at the same top',
    two.cards.length === 2 && two.cards[0].top === two.cards[1].top && inside(two)
      && three.cards.length === 3 && inside(three) && three.cards[0].top === three.cards[1].top && three.cards[2].top > three.cards[0].top, { two, three });

  // Let the page handle the paste and one drop, as it would with the keyboard and pointer.
  const names = ['where every bed of beans and marigolds goes this year and the next.txt', 'marigolds by the old mill wall and the water butt behind it.md', 'water and shade for the seedlings in week twelve and after.csv'];
  const lines = Array.from({ length: 8 }, (_, i) => `line ${i + 1}`);
  try {
    for (const height of [500, 800, 400]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 700, height, deviceScaleFactor: 2, mobile: false });
      await open(`${base}/`);
      await until(() => ev(() => !!document.querySelector('main .prompt') && !!document.querySelector('.bot-pill[aria-expanded=false]')), 15000, 'the narrow conversation');
      await ev(async () => {
        document.documentElement.dataset.text = 'large';
        document.querySelector('.bot-pill').click();
        await document.fonts.ready;
      });
      await until(() => ev(() => {
        const panel = document.querySelector('.app[data-narrow-open] > .details');
        return panel?.getBoundingClientRect().width === 188 && !panel.getAnimations().length
          && panel.querySelector('[role=tab][aria-selected=true]')?.textContent.trim() === 'Activity';
      }), 5000, 'Activity open beside the conversation');
      await wait(1050); // boxMoves.ts leaves the initial draft still for the first second.
      await ev((text) => {
        const prompt = document.querySelector('main .prompt'), data = new DataTransfer();
        prompt.focus();
        data.setData('text/plain', text);
        prompt.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, lines.join('\n'));
      await until(() => ev(() => {
        const box = document.querySelector('main .composer[data-over]');
        return box && !box.getAnimations().length;
      }), 5000, 'the pasted lines at rest above the buttons');
      if (height === 400) {
        // Once a file already waits, adding a row takes room from Prompt without moving the box.
        const another = async (count) => {
          await pick(names[count - 1]);
          await until(() => ev((n) => {
            const box = document.querySelector('main .composer.waiting');
            return box?.querySelectorAll('.attach-file:not([data-read=reading])').length === n && !box.getAnimations().length;
          }, count), 5000, `file ${count} read and the box at rest`);
          return ev((last) => {
            const p = document.querySelector('main .prompt'), frame = p.getBoundingClientRect(), s = getSelection();
            const r = s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null;
            return { window: innerHeight, box: p.closest('.composer').getBoundingClientRect().height, room: frame.height, scroll: p.scrollTop,
              editing: document.activeElement === p && s.isCollapsed && p.contains(s.focusNode) && s.focusNode.data?.slice(0, s.focusOffset).endsWith(last),
              seen: r?.height > 0 && r.top >= frame.top - 0.5 && r.bottom <= frame.bottom + 0.5,
              page: scrollY, log: document.querySelector('main .transcript').scrollTop };
          }, lines.at(-1));
        };
        const one = await another(1);
        precondition('one file and the caret in sight at the end of line eight', one.window === 400 && one.box === 256 && one.room === 140 && one.editing && one.seen, one);
        const two = await another(2);
        check('a second row keeps the same caret in sight without a key press or scrolling the conversation',
          two.window === one.window && two.box === one.box && two.room === 76 && two.editing && two.seen && two.scroll > one.scroll
            && two.page === one.page && two.log === one.log, { one, two });
        continue;
      }
      await ev((names) => {
        const data = new DataTransfer();
        names.forEach((name, i) => data.items.add(new File([`report ${i}\n`], name, { type: 'text/plain' })));
        document.querySelector('main .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
      }, names);
      await until(() => ev(() => {
        const box = document.querySelector('main .composer.waiting');
        const read = [...box.querySelectorAll('.attach-file:not([data-read=reading])')];
        return read.length === 3 && new Set(read.map((c) => Math.round(c.getBoundingClientRect().top))).size === 3 && !box.getAnimations().length;
      }), 8000, 'three files read on three rows and the box at rest');

      // No scroll or focus before the hit tests. Measure the ink of the last line inside Prompt.
      const s = await ev((last) => {
        const box = document.querySelector('main .composer'), p = box.querySelector('.prompt'), list = box.querySelector('.composer-attachments');
        const hit = (b) => {
          if (!b || b.disabled) return false;
          const r = b.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
            && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        };
        const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), range = document.createRange(), frame = p.getBoundingClientRect();
        let visible = false;
        while (walk.nextNode()) {
          const t = walk.currentNode;
          if (!t.data.endsWith(last)) continue;
          range.setStart(t, t.length - last.length);
          range.setEnd(t, t.length);
          const r = range.getBoundingClientRect();
          visible = r.height > 0 && r.top >= Math.max(0, frame.top - 0.5) && r.bottom <= Math.min(innerHeight, frame.bottom + 0.5);
        }
        const send = box.querySelector('[aria-label="Send message"]');
        return { width: innerWidth, height: innerHeight, scrollY, line: getComputedStyle(p).lineHeight, lines: p.innerText.split('\n').filter(Boolean),
          box: box.getBoundingClientRect().height, send: hit(send), bottom: send?.getBoundingClientRect().bottom, visible,
          prompt: frame.height, scroll: p.scrollTop, filesFit: list.scrollHeight <= list.clientHeight,
          open: [...list.querySelectorAll('.attach-file-open')].filter(hit).map((b) => b.getAttribute('aria-label')) };
      }, lines.at(-1));
      precondition(`700 × ${height}, Large, eight lines still in Prompt`,
        s.width === 700 && s.height === height && s.line === '23px' && JSON.stringify(s.lines) === JSON.stringify(lines), s);
      check(`700 × ${height}: Send lies wholly in the window and takes a press at its centre with the page at the top`, s.scrollY === 0 && s.send, s);
      check(`700 × ${height}: the last pasted line is visible in Prompt, which scrolls in the short window`,
        s.visible && (height !== 500 || (s.scroll > 0 && s.prompt >= 23 && s.prompt < 184)), s);
      check(`700 × ${height}: the three Open buttons can be pressed without scrolling the files`,
        s.filesFit && s.open.length === names.length && names.every((name) => s.open.includes(`Open ${name}`)), s);
      if (height === 800) check('control: in a tall window the box keeps all 428 px and all eight lines fit', Math.abs(s.box - 428) < 0.5 && s.prompt === 184 && s.scroll === 0, s);
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/`); // Clear the draft, files and temporary Large setting.
  }
}
