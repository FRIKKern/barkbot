// The shape and colour picks are named groups: in Create new Bot and in the avatar editor (both draw
// CharacterLooks), the 13 shape buttons sit in a role=group named "Character shape" and the
// 11 swatches in one named "Character color". An aria-label on a div with no role names nothing,
// so a screen reader heard the buttons with no group around them.
// The pages are the oracle scenes /gate/oracle-new-bot-dialog and /gate/oracle-edit-avatar.
const SCENES = [
  ['Create new Bot', 'oracle-new-bot-dialog', 'new-bot-dialog'],
  ['the avatar editor', 'oracle-edit-avatar', 'edit-avatar'],
];

export async function looksGroups({ check, precondition, ev, open, base, until }) {
  for (const [where, scene, layer] of SCENES) {
    await open(`${base}/gate/${scene}`);
    const sel = `.overlay[data-overlay='${layer}']`;
    await until(async () => (await ev((s) => document.querySelectorAll(`${s} .shape-btn`).length > 0, sel)), 15000, where).catch(() => {});
    const seen = await ev((s) => {
      const root = document.querySelector(s);
      const group = (label) => {
        const g = root?.querySelector(`[aria-label="${label}"]`);
        return g ? { role: g.getAttribute('role'), shapes: g.querySelectorAll('.shape-btn').length, swatches: g.querySelectorAll('.swatch').length } : null;
      };
      return {
        shapeButtons: root ? root.querySelectorAll('.shape-btn').length : 0,
        swatchButtons: root ? root.querySelectorAll('.swatch').length : 0,
        shape: group('Character shape'),
        colour: group('Character color'),
      };
    }, sel);
    precondition(`${where} is up with its 13 shapes and 11 swatches`, seen.shapeButtons === 13 && seen.swatchButtons === 11, seen);
    check(`in ${where}, the 13 shapes sit in a role=group named Character shape and the 11 swatches in one named Character color`,
      seen.shape?.role === 'group' && seen.shape.shapes === 13 && seen.shape.swatches === 0
        && seen.colour?.role === 'group' && seen.colour.swatches === 11 && seen.colour.shapes === 0, seen);
  }
}
