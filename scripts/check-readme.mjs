// Offline and shared by npm run check and node scripts/check-readme.mjs.
// Python's standard library parses HTML attributes and XML without an install.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { checkHero, FILES } from './generate-hero.mjs';
import { path, read, slices, sliceStatus } from './lib/data.mjs';

const family = [
  'barkpark', 'agility-editor', 'portable-doc', 'barkpark-studio', 'fluid-editor',
  'barkever', 'barkbot', 'barkdown', 'minmacs', 'barkpark-supervision',
];

export function checkCopy(markdown, milestones, roadmap = slices(), states = sliceStatus(roadmap)) {
  const failures = [];
  const footer = markdown.split('\n').find((line) => line.startsWith('**Barkpark ecosystem**')) || '';
  for (const repo of family) {
    if (!footer.includes(`[${repo}](https://github.com/FRIKKern/${repo})`)) failures.push(`missing ecosystem link to ${repo}`);
  }
  // Use the same board state as generate-roadmap.mjs, including the first unsigned slice.
  const done = roadmap.filter(({ id }) => states[id].state === 'done').length;
  const next = roadmap.find(({ id }) => states[id].state === 'now');
  const count = `${done} of ${roadmap.length} slices complete.`;
  const status = markdown.split('## Where we are\n')[1]?.split('\n## ')[0] || '';
  for (const [section, text] of [['milestone alt text', milestones.alt], ['Where we are', status]]) {
    if (!text?.includes(count) || (next && !text.includes(`${next.name} is next.`))) {
      failures.push(`${section} disagrees with parity/board.json (${count}${next ? ' ' + next.name + ' is next.' : ''})`);
    }
  }
  for (const file of ['milestones-light.svg', 'milestones-dark.svg']) {
    const strip = milestones[file];
    if (!strip?.labels.includes(`${done} / ${roadmap.length}`) ||
        !strip.description.startsWith(`${done} of ${roadmap.length} slices delivered.`) ||
        (next && !strip.description.includes(`${next.id} ${next.name} (in motion)`))) {
      failures.push(`${file} disagrees with parity/board.json`);
    }
  }
  return failures;
}

export function checkReadme() {
  const { widths, failures } = checkHero();
  const art = JSON.parse(execFileSync('python3', [path('scripts', 'readme-brand.py'), path('README.md')], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000,
  }));
  failures.push(...art.failures, ...checkCopy(read('README.md'), art.milestones));
  for (const file of Object.values(FILES)) {
    if (!art.heroes.includes(file)) failures.push(`missing hero reference to ${file}`);
  }
  if (!art.links || !art.count || !widths) failures.push('expected local links, brand SVGs and measured hero text');
  return { widths, count: art.count, links: art.links, failures };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { count, widths, links, failures } = checkReadme();
  if (failures.length) {
    failures.forEach((problem) => console.error(`README.md: ${problem}`));
    process.exitCode = 1;
  } else console.log(`README: ${links} local references, copy, ${count} brand SVGs and 3 generated heroes (${widths} measured strings) OK`);
}
