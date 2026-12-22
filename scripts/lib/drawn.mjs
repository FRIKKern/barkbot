// What is drawn, read from a screenshot: a covered line or a blended colour is seen as a person sees it, which a computed
// style does not say. drawn(page, ev) gives (x, y, w, h) => rows of [r, g, b], in CSS px, the middle pixel of each.
export const drawn = (page, ev) => async (x, y, w, h) => {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 1 } });
  return ev(async (png, w, h) => {
    const bits = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const c = new OffscreenCanvas(bits.width, bits.height), g = c.getContext('2d');
    g.drawImage(bits, 0, 0);
    const k = bits.width / w, all = g.getImageData(0, 0, bits.width, bits.height).data;
    return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => { const o = (Math.floor((j + 0.5) * k) * bits.width + Math.floor((i + 0.5) * k)) * 4; return [all[o], all[o + 1], all[o + 2]]; }));
  }, data, w, h);
};
const lum = (v) => v.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
export const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };
export const near = (a, b, by) => !!a && a.every((v, i) => Math.abs(v - (Array.isArray(b) ? b[i] : b)) <= by);
