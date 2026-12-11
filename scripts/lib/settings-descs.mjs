// The Settings descriptions a capture shows, as lengths (O2: Grok's copy is redacted to textLength).
// A wrapped description sits under its row's label, at the label's left: the next element with text
// after the label holds no text of its own but a length, and is two lines tall (13/18: 36).
// SettingsParts.tsx Description shows that length as placeholder words in a gate scene, and
// check.mjs holds every `desc={{lines: 2, len}}` in SettingsPages.tsx to it.
export function capturedDescs(state) {
  const els = state.elements;
  const out = new Map();
  els.forEach((label, k) => {
    if (!label.text) return;
    const d = els.slice(k + 1).find((x) => x.text || x.textLength);
    if (!d || d.text || !(d.box[3] >= 30) || Math.abs(d.box[0] - label.box[0]) > 1) return;
    out.set(label.text, d.textLength);
  });
  return out;
}

// Each `<DescRow label="…" desc={{lines: 2, len: n}}` in a page's source: [label, n].
export const sourceDescs = (src) => [...src.matchAll(/<DescRow label="([^"]+)" desc=\{\{lines: 2, len: (\d+)\}\}/g)].map((m) => [m[1], Number(m[2])]);
