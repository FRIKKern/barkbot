// Words pasted into Prompt go in as plain text (Composer.tsx's paste handler). Before, only files were
// taken and a paste from a web page landed with its HTML: fonts, colours, links and remote <img> tags
// showed (and loaded) in the box, though only its words were sent. Control: a pasted PNG still waits.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after a drop anywhere).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function pastePlain({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const sent0 = stub.sent.length;
  // A paste as the browser hands it over: the page's HTML beside its plain words, or a picture file.
  const paste = (kind) => ev(([k, b64]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    const dt = new DataTransfer();
    if (k === 'html') {
      dt.setData('text/html', '<b style="color:red">bold</b><img src="x">');
      dt.setData('text/plain', 'bold');
    } else dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'pasted.png', { type: 'image/png' }));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [kind, PNG]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.innerText.trim(),
      marks: p.querySelectorAll('b, img, [style], font, span, a').length,
      html: p.innerHTML,
      waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    };
  });

  const htmlTaken = await paste('html');
  await until(async () => (await seen()).words === 'bold', 5000, 'the pasted words').catch(() => {});
  const words = await seen();
  check('pasting <b style=color:red>bold</b><img src=x> into Prompt leaves no b, img or style in the box and reads bold',
    htmlTaken && words.words === 'bold' && words.marks === 0 && !/<(b|img)\b|style=/i.test(words.html) && words.waiting.length === 0, { words });

  const pngTaken = await paste('png');
  await until(async () => (await seen()).waiting.length === 1, 5000, 'the pasted picture').catch(() => {});
  const png = await seen();
  check('control: a pasted PNG still waits as a picture, and the pasted words stay as they were',
    pngTaken && png.waiting.length === 1 && /pasted\.png/.test(png.waiting[0] ?? '') && png.words === 'bold' && stub.sent.length === sent0, { png });

  // Leave the box empty for what runs next.
  await ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });
}
