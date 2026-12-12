import { readState } from './data.mjs';

export async function settingsDeviceScene({ check, precondition, ev, open, base, until }) {
  const fixture = readState('oracle-settings-computer.json');
  const label = fixture.elements.find((e) => e.text === 'Computer · Online now')?.text;
  const look = () => ev(() => {
    const page = document.querySelector('.overlay[data-overlay="settings-computer"] .set-page');
    const state = page?.querySelector('.set-device-state');
    const dot = state?.querySelector('.set-dot.on');
    return {
      page: page?.querySelector('h2')?.textContent,
      text: state?.textContent,
      visible: state?.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      dot: dot?.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      tooltip: state?.getAttribute('title'),
    };
  });

  await open(`${base}/gate/${fixture.id}`);
  await until(async () => (await look()).page === 'Computer', 15000, 'the Computer scene').catch(() => {});
  const device = await look();
  precondition('the Computer page and captured online status are available', device.page === 'Computer' && !!label, device);
  check('the scene displays the captured online line and its dot', device.visible && device.text === label && device.dot, device);
  check('the visible online line has no last-opened tooltip in this fixture', device.visible && device.text === label && device.tooltip === null, device);
}
