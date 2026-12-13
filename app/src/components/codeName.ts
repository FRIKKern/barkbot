// What a screen reader calls a code block (CodeBlock.tsx): the fence's language word spelled out, so a
// ```ts block is "TypeScript code" and not the caption's two letters "t s". The name sits on the box (a
// group, heard on the way in) and on a wide block's scroll area (heard when it takes the focus).
// A word we do not know is read as typed ("```zig": "zig code"); a bare fence, a blank word or a
// plain-text word is "Code". The caption on screen keeps the word as typed (aria-hidden: the name says it).
const NAMES: Record<string, string> = {
  ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX', js: 'JavaScript', javascript: 'JavaScript', jsx: 'JSX',
  mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', python: 'Python',
  sh: 'Shell', shell: 'Shell', bash: 'Bash', zsh: 'Zsh', console: 'Console',
  json: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', xml: 'XML', html: 'HTML', css: 'CSS', sql: 'SQL',
  md: 'Markdown', markdown: 'Markdown', diff: 'Diff',
  rb: 'Ruby', ruby: 'Ruby', go: 'Go', rs: 'Rust', rust: 'Rust', java: 'Java', kt: 'Kotlin', kotlin: 'Kotlin',
  swift: 'Swift', c: 'C', h: 'C', cpp: 'C++', 'c++': 'C++', cs: 'C#', csharp: 'C#', php: 'PHP',
}
const PLAIN = new Set(['text', 'txt', 'plain', 'plaintext'])

/** The accessible name of a code block whose fence says `lang`. */
export function codeName(lang?: string): string {
  const word = lang?.trim() ?? ''
  if (!word || PLAIN.has(word.toLowerCase())) return 'Code'
  // Own keys only: a fence word from a reply like `constructor` or `__proto__` must not read a built-in property.
  const key = word.toLowerCase()
  return `${Object.prototype.hasOwnProperty.call(NAMES, key) ? NAMES[key] : word} code`
}
