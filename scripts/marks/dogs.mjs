// The Barkpark dog, copied unchanged from Owner Studio's BarkUI (pilot-kit panel/v2/barkui/dogs.mjs).
// scripts/generate-hero.mjs draws it at the top of the hero's rail.
// dogs.mjs: the Barkpark dog in one pose per theme, 16x16 stitches.
// '#' ink, 'T' the one rose tongue (#e5577a), '+' an ink prop (moon, ball, water).
// Every pose keeps the spitz silhouette of the mark (pointed ears, curled tail) and
// exactly one tongue stitch, below the jaw, a little back from the nose.
// THE Barkpark dog mark, and only it: the owner-chosen one-stitch tongue, variant B (claude-shared/lead/barkui/
// work/wider/tongue/dog-tongue-B.svg, the "right dog" of tongue-v2.png), copied cell for cell. Every theme draws
// this exact grid; a theme only recolours the ink (currentColor). No theme poses: the invented ones (walk, nap,
// dusk, swim) read as a different animal and are gone. dog-gate.mjs holds every render to this grid.
export const CANON = [
    '.........#.#....',
    '.........###....',
    '........#####...',
    '........##.###..',
    '........#######.',
    '........######..',
    '.......#####.T..',
    '..###.######....',
    '.#...#######....',
    '.#..########....',
    '..##########....',
    '..##########....',
    '..#######.##....',
    '..#######.##....',
    '..#######.##....',
    '.########.###...',
]
export const POSES = { sit: CANON }

export function dogSvg(_pose, size = 32, label = 'Barkpark dog') {
  const rows = CANON // whatever pose a caller names, the mark is the mark
  const rects = { ink: [], tongue: [] }
  rows.forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      const c = row[x]
      if (c === '#' || c === '+') rects.ink.push(`M${x} ${y}h1v1h-1z`)
      if (c === 'T') rects.tongue.push(`M${x} ${y}h1v1h-1z`)
    }
  })
  if (rects.tongue.length !== 1) throw new Error(`pose ${pose}: ${rects.tongue.length} tongues`)
  return `<svg class="tb-dog" viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="${label}"><path fill="currentColor" d="${rects.ink.join('')}"/><path fill="#e5577a" d="${rects.tongue.join('')}"/></svg>`
}
