// The window's focus, for every rule that needs a window with it or without it: the one way in, so none of them rests
// on what the browser happens to say. CDP focus emulation gives a headless page the focus, real: hasFocus(), :focus
// and the keyboard. Taking it away is not CDP's to give: a press gives the page a focus of its own that stays with
// emulation off, and a fresh load sometimes has one too (hosted run of train 26: "Ada's page is open and the window
// has no focus" stopped the whole worker). So a window without the focus is a stand-in: document.hasFocus() says no
// and the window gets the blur a person's Command+Tab would give it. It holds through presses, loads and reloads until
// the focus is given back. What it does not do: the focused element keeps its place and gets no blur of its own.
// So no rule on it sees a fault in what a field does when its window is left: a bot's name and description are saved
// then (Details.tsx, BotLine.tsx), dictation stops (Composer.tsx), a hint a control shows for the keyboard goes
// (tips.tsx), an open list in Settings closes (SettingsParts.tsx), and one message at a time lets go (oneMessage.ts).
const leave = () => {
  if (document.hasFocus.standIn) return;
  document.hasFocus = Object.assign(() => false, { standIn: true });
  window.dispatchEvent(new Event('blur'));
};
const back = () => {
  if (!document.hasFocus.standIn) return;
  delete document.hasFocus;
  window.dispatchEvent(new Event('focus'));
};

/** For one page: focus(true) gives its window the focus, focus(false) takes it away. */
export function pageFocus(page) {
  let script = null; // what each new document runs first, while the window is without the focus
  return async (on) => {
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (!on) {
      await page.send('Page.enable'); // without it the script never runs on the next page (settings-theme.mjs)
      script ??= (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${leave})()` })).identifier;
      await page.evaluate(leave);
    } else if (script !== null) {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
      script = null;
      await page.evaluate(back);
    }
  };
}
