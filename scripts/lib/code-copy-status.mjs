// Two quick presses with the same result update the same polite status once per press.
// Before, the second press only reset the timer, so it was silent.
const COPY = '.bubble[data-role="assistant"] button[aria-label="Copy code"]';
const STATUS = '.code-status[role="status"][aria-live="polite"]';
const CODE = 'npm run host';

export async function codeCopyStatus({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how do I start it' },
    { seq: 2, role: 'assistant', source_markdown: ['Run:', '', '```', CODE, '```'].join('\n') },
  ];
  await open(`${base}/`);
  const shown = () => ev(([copy, status]) => !!document.querySelector(copy)?.closest('.code-box')?.querySelector(status), [COPY, STATUS]);
  await until(shown, 30000, 'the code block with a polite status').catch(() => {});
  precondition('the stored reply shows a code block with a polite copy status', await shown(), {});

  for (const [ok, word] of [[true, 'Copied'], [false, 'Could not copy']]) {
    const result = await ev(([copySelector, statusSelector, ok]) => {
      const copy = document.querySelector(copySelector);
      const status = copy.closest('.code-box').querySelector(statusSelector);
      const attempts = [];
      const updates = [];
      let refusals = 0;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => {
          attempts.push(text);
          if (!ok) throw new Error('Clipboard refused');
        } },
      });
      document.execCommand = (command) => {
        if (command === 'copy') refusals++;
        return false;
      };
      return new Promise((resolve) => {
        const finish = () => {
          watcher.disconnect();
          resolve({ attempts, refusals, updates });
        };
        const deadline = setTimeout(finish, 1000);
        const watcher = new MutationObserver(() => {
          if (!status.textContent) return;
          updates.push(status.textContent);
          // Press while the first result is still in the live region.
          if (updates.length === 1) copy.click();
          if (updates.length === 2) {
            clearTimeout(deadline);
            setTimeout(finish, 100);
          }
        });
        watcher.observe(status, { childList: true, characterData: true, subtree: true });
        copy.click();
      });
    }, [COPY, STATUS, ok]);
    check(`two quick code copies that say "${word}" give one polite status update each`,
      JSON.stringify(result.attempts) === JSON.stringify([CODE, CODE]) && result.refusals === (ok ? 0 : 2)
        && JSON.stringify(result.updates) === JSON.stringify([word, word]), result);
  }
  stub.rows = [];
}
