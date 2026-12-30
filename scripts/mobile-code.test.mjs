// Render the real GetMobile and qr.ts at the last address that fits and the first that doesn't.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overlays } from './lib/drawn-overlay.mjs';

async function mobile(t, bytes) {
  // Vary one host label. The live dialog gets location.origin, without a path or query.
  const prefix = 'https://' + ('a'.repeat(60) + '.').repeat(3), suffix = '.example.org';
  const address = new URL(prefix.padEnd(bytes - suffix.length, 'b') + suffix).origin;
  assert.equal(Buffer.byteLength(address), bytes);
  const page = await (await overlays(t)).mount('GetMobile.tsx', 'GetMobile', { address });
  const dialog = page.find('BarkBot on your phone', 'dialog');
  assert.ok(dialog);
  return { page, dialog, address };
}

function copyLink(page) {
  const button = page.find('Copy link', 'button');
  assert.ok(button);
  assert.deepEqual(page.acts, []);
  page.press(button);
  assert.deepEqual(page.acts, ['clipboard']);
}

test('a 213-byte origin still has a code to scan and Copy link', async (t) => {
  const { page, address } = await mobile(t, 213);
  const frame = page.find(`QR code that opens ${address}`, 'img');
  assert.ok(frame);
  assert.ok(page.all().some((n) => n.tag === 'path' && n.parent.tag === 'svg' && n.parent.parent === frame && n.props.d?.length));
  assert.ok(page.find('Scan with your camera to open BarkBot', 'p'));
  copyLink(page);
});

test('a 214-byte origin offers Copy link without an empty frame or instructions to scan', async (t) => {
  const { page, dialog } = await mobile(t, 214);
  assert.ok(page.find('Copy the link to open BarkBot', 'p'));
  assert.doesNotMatch(page.words(dialog), /scan/i);
  assert.ok(!page.all().some((n) => n.props.className?.split(/\s+/).includes('mobile-code')));
  assert.ok(!page.all().some((n) => page.role(n) === 'img'));
  copyLink(page);
});
