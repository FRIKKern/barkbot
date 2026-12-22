// The 12 pt band under the panel's tabs fades from the panel's own ground, so the rows scroll away under the tabs.
// Before, it was the dark ground's rgb(18, 18, 18) whatever the theme: a black stripe across the panel in Light. The
// theme is put on <html> as chat/theme.ts puts it, on the oracle scene. The other theme is the control: each has its
// own ground, so one fixed colour cannot hold both. Nothing here moves, and nothing is kept: the attribute goes again.
export async function tabsBand({ check, precondition, ev, open, base, until }) {
  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev(() => !!document.querySelector('.tabs-fade')), 15000, 'the oracle scene').catch(() => {});
  const was = await ev(() => document.documentElement.getAttribute('data-theme'));
  const read = (theme) => ev((theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    const band = document.querySelector('.tabs-fade'), body = document.querySelector('.details-body');
    if (!band || !body) return null;
    const [from, to] = getComputedStyle(band).backgroundImage.match(/rgba?\([^)]*\)/g) ?? [];
    return { ground: getComputedStyle(body).backgroundColor, from, to, high: band.getBoundingClientRect().height };
  }, theme);
  try {
    const dark = await read('dark'), light = await read('light');
    precondition('the panel and its band are there, and the two themes have different grounds', !!dark && !!light && dark.ground !== light.ground, { dark, light });
    const ok = (x) => x.from === x.ground && x.to === 'rgba(0, 0, 0, 0)' && x.high === 12;
    check('the band under the tabs fades from the panel\'s own ground to clear, in Dark and in Light', ok(dark) && ok(light), { dark, light });
  } finally {
    await ev((was) => { if (was === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', was); }, was).catch(() => {});
  }
}
