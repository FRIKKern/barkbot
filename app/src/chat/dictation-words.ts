// Spoken punctuation in English dictation (Composer.tsx's Start voice input). Chrome's recognizer
// gives no marks on desktop, so 'comma', 'period', 'full stop', 'question mark', 'exclamation mark',
// 'new line' and 'new paragraph' said in an en-* language become , . ? ! and a line break. A mark
// joins the word before it with no space; the next word after . ? or ! starts with a capital. Other
// languages are left as heard. The result is the paragraphs: one, plus one more per line break.

const MARKS: Record<string, string> = {
  comma: ',',
  period: '.',
  'full stop': '.',
  'question mark': '?',
  'exclamation mark': '!',
  'exclamation point': '!',
  'new line': '\n',
  'new paragraph': '\n',
}

export function dictated(heard: string, lang: string): string[] {
  if (!/^en(-|$)/i.test(lang)) return [heard]
  const words = heard.split(/\s+/).filter(Boolean)
  const lines: string[][] = [[]]
  let capital = false
  for (let i = 0; i < words.length; i++) {
    const two = i + 1 < words.length ? `${words[i]} ${words[i + 1]}`.toLowerCase() : ''
    const mark = MARKS[two] ?? MARKS[words[i].toLowerCase()]
    if (mark && MARKS[two]) i++
    const line = lines[lines.length - 1]
    if (mark === '\n') lines.push([])
    else if (mark) {
      if (line.length) line[line.length - 1] += mark
      else line.push(mark)
      if (mark !== ',') capital = true
    } else {
      line.push(capital ? words[i][0].toUpperCase() + words[i].slice(1) : words[i])
      capital = false
    }
  }
  return lines.map((l) => l.join(' '))
}
