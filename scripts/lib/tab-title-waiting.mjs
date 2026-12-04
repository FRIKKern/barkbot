// The browser tab counts the other bots waiting for you (the fleet says blocked) along with those
// with a reply not yet read, each bot once (app/src/routes/index.tsx): a bot stopped to ask shows
// from another tab. Two bots: the second's fleet flips to blocked while the first is open, and the
// tab reads '(1) <first> · BarkBot'; idle takes the count away (blocked then idle is no reply, so
// nothing unread is left). Control: before the flip, the title has no count.
export async function tabTitleWaiting({ check, precondition, ev, open, base, until, wait, flip, live, first, second }) {
  const title = () => ev(() => document.title);
  const plain = `${first.name} · BarkBot`;
  const counted = `(1) ${first.name} · BarkBot`;
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await until(async () => (await title()) === plain, 5000, 'the plain title').catch(() => {});
  const before = await title();
  precondition(`${first.name}'s page is open`, (await live()).header === first.name, { header: (await live()).header });
  check(`control: ${first.name} open, no bot waiting: the tab reads '${plain}'`, before === plain, { before });

  flip(second.session, 'blocked');
  await until(async () => (await title()) === counted, 5000, 'the counted title').catch(() => {});
  await wait(300);
  const waiting = await title();
  check(`${second.name}'s fleet flips to blocked while ${first.name} is open: the tab reads '${counted}'`, waiting === counted, { waiting });

  flip(second.session, 'idle');
  await until(async () => (await title()) === plain, 5000, 'the plain title again').catch(() => {});
  await wait(300);
  const after = await title();
  check(`${second.name} idle again: the tab reads '${plain}', no count`, after === plain, { after });
}
