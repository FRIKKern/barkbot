// Says where a page that no longer answers stands. A rule names each step with at(); when one read of
// the page takes over 8 s, Chrome is asked to pause and the script's own calls are printed, three times.
// No pause means that no script ran: then a dialog or a crashed tab, each said by its own line, or a
// read that waits. It judges nothing: the run's own deadline still ends the rule.
const SLOW_MS = 8000, PAUSE_MS = 3000;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function whereItStops(page) {
  let step = 'before the first step', on = false, asked = false, paused = null;
  const say = (text) => console.log(`  · where: ${text}`);
  const quiet = (method, params) => page.send(method, params).catch((e) => say(`${method}: ${e.message}`));
  page.on('Debugger.paused', (p) => { if (paused) paused(p); else quiet('Debugger.resume'); });
  page.on('Inspector.targetCrashed', () => say(`the tab CRASHED at: ${step}`));
  page.on('Page.javascriptDialogOpening', (p) => say(`a dialog (${p.type}) opened at: ${step}`));

  const line = async ({ functionName, location: { scriptId, lineNumber, columnNumber }, url }) => {
    const got = await Promise.race([page.send('Debugger.getScriptSource', { scriptId }).catch(() => null), sleep(1000)]);
    const code = got?.scriptSource?.split('\n')[lineNumber]?.slice(Math.max(0, columnNumber - 60), columnNumber + 100).trim() ?? '';
    return `${functionName || '(no name)'} ${url.split('/').pop()}:${lineNumber + 1}:${columnNumber + 1}  ${code}`;
  };
  const ask = async () => {
    say(`no answer for ${SLOW_MS / 1000} s at: ${step}`);
    for (let n = 1; n <= 3; n++) {
      const stop = new Promise((ok) => { paused = ok; });
      quiet('Debugger.pause');
      const p = await Promise.race([stop, sleep(PAUSE_MS)]);
      paused = null;
      if (!p) { say(`look ${n}: no script paused within ${PAUSE_MS / 1000} s`); continue; }
      for (const f of p.callFrames.slice(0, 8)) say(`look ${n}: ${await line(f)}`);
      quiet('Debugger.resume');
      await sleep(200);
    }
  };
  return {
    at: (name) => { step = name; if (on) say(name); },
    start: async () => { await page.send('Inspector.enable'); await page.send('Page.enable'); await page.send('Debugger.enable'); on = true; },
    stop: async () => { on = false; await page.send('Debugger.disable'); },
    around: (evaluate) => async (...args) => {
      const timer = on && !asked ? setTimeout(() => { asked = true; ask().catch((e) => say(e.message)); }, SLOW_MS) : null;
      try { return await evaluate(...args); } finally { clearTimeout(timer); }
    },
  };
}
