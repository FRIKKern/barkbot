// A rule that leaves a page asking «Leave site?» (a beforeunload dialog: words not saved, a message on its way) hangs the
// next Page.navigate until the page deadline ends the whole worker, and every rule after it is lost without a word of
// which one did it (bot-description, 22 December 2026). So each page opened or reloaded for a rule goes through here: a
// dialog that stands in the way is said, by the rule that had the page before, and answered yes, and the run goes on.
// It is a fault (`fault` counts a red): what a rule opens, it closes. Only while a page is being left: a dialog a rule
// asks for itself is that rule's own.
//   page   the CDP page: { on, send }
//   owner  () => the rule whose page is being left, or null
//   fault  (words) => void
export function leftDialogs(page, { owner, fault }) {
  let leaving = false, asked = false;
  page.on('Page.javascriptDialogOpening', ({ type, message, url }) => {
    if (!leaving) return;
    if (!asked) fault(`${owner() ?? 'the page before'} leaves a ${type} dialog in the way of the next page${message ? ` ${JSON.stringify(message)}` : ''}: ${url}`);
    page.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); // gone already: nothing in the way
  });
  /** Run `go` (a Page.navigate or Page.reload) with a dialog in its way named and answered. `asks`: the rule leaves the page
   *  while it has something to lose, so the question belongs there: answered yes, and no fault. */
  return async (go, { asks = false } = {}) => {
    await page.send('Page.enable'); // else Chrome never tells of one
    leaving = true; asked = asks;
    try { return await go(); } finally { leaving = asked = false; }
  };
}
