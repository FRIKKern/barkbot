// The picture's own menu in the viewer (Viewer.tsx askMenu), opened by a real right-click on its middle: its rows, and a
// press on one. For the rules of what it does: viewer-1111.mjs, viewer-copy.mjs, viewer-copy-refused.mjs.
export const viewerMenu = ({ ev, page, until, click }) => {
  const rows = () => ev(() => { const m = document.querySelector('[role=menu][aria-label="Picture actions"]'); return m && { rows: [...m.querySelectorAll('[role=menuitem]')].map((i) => { const r = i.getBoundingClientRect(); return { text: i.textContent.trim(), at: [r.x + r.width / 2, r.y + r.height / 2], hit: m.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; }), box: (({ x, y, width, height }) => [x, y, width, height].map((v) => Math.round(v * 10) / 10))(m.getBoundingClientRect()), focus: m.contains(document.activeElement) }; });
  const ask = async () => {
    const at = await ev(() => { const r = document.querySelector('[role=dialog].viewer .viewer-stage > img')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (!at) return null;
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'right', clickCount: 1 });
    await until(async () => !!(await rows()), 3000, "the picture's menu").catch(() => {});
    return { at, ...(await rows()) };
  };
  const pick = async (text) => { const row = (await rows())?.rows.find((r) => r.text === text); if (row) await click(...row.at); return !!row; };
  return { rows, ask, pick };
};
