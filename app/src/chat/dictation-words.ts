// Spoken punctuation in English dictation (Composer.tsx's Start voice input). Chrome's recognizer
// gives no marks on desktop, so 'comma', 'period', 'full stop', 'question mark', 'exclamation mark',
// 'colon', 'semicolon', 'dash', 'open quote', 'close quote', 'new line' and 'new paragraph' said in
// an en-* language become , . ? ! : ; - " " and line breaks. Most marks join the word before them
// with no space; a dash stands between spaces; an open quote joins the word after it, across a
// line break too ('open quote new paragraph dear' puts the quote on Dear, not at the line's end). New line is
// one break and new paragraph two, so an empty line sits between. The next word after . ? ! or a
// new paragraph starts with a capital. Other languages are left as heard. The result is the
// paragraphs: one, plus one more per line break.

// Where a mark sits: 'joins' the word before, 'opens' onto the word after, 'alone' between spaces,
// or 'breaks' the line.
type Sits = 'joins' | 'opens' | 'alone' | 'breaks'

const MARKS: Record<string, [string, Sits]> = {
  comma: [',', 'joins'],
  period: ['.', 'joins'],
  'full stop': ['.', 'joins'],
  'question mark': ['?', 'joins'],
  'exclamation mark': ['!', 'joins'],
  'exclamation point': ['!', 'joins'],
  colon: [':', 'joins'],
  semicolon: [';', 'joins'],
  'close quote': ['"', 'joins'],
  dash: ['-', 'alone'],
  'open quote': ['"', 'opens'],
  'new line': ['\n', 'breaks'],
  'new paragraph': ['\n\n', 'breaks'],
}

// Own keys only: a dictated word like 'constructor' or '__proto__' must not read a built-in property.
const markOf = (said: string): [string, Sits] | undefined => (Object.prototype.hasOwnProperty.call(MARKS, said) ? MARKS[said] : undefined)

/** Only the separator supplied by the box can go away, never a space the person typed. */
export function dictated(heard: string, lang: string, gap = ''): string[] {
  if (!/^en(-|$)/i.test(lang)) return [heard ? gap + heard : '']
  const words = heard.split(/\s+/).filter(Boolean)
  const lines: string[][] = [[]]
  let capital = false
  let opened = '' // an open quote waiting for the word after it
  const flush = (line: string[]) => {
    if (opened) line.push(opened)
    opened = ''
  }
  for (let i = 0; i < words.length; i++) {
    const two = i + 1 < words.length ? `${words[i]} ${words[i + 1]}`.toLowerCase() : ''
    const pair = markOf(two)
    const said = pair ?? markOf(words[i].toLowerCase())
    // Tell open from close before both become a double quote. Literal marks must stand alone (.5 and .env are words).
    if (i === 0 && (said?.[1] === 'joins' || /^[,.?!:;]$/.test(words[i]))) gap = ''
    if (pair) i++
    const line = lines[lines.length - 1]
    if (!said) {
      line.push(opened + (capital ? words[i][0].toUpperCase() + words[i].slice(1) : words[i]))
      opened = ''
      capital = false
      continue
    }
    const [mark, sits] = said
    if (sits === 'opens') opened += mark
    else if (sits === 'breaks') {
      // An open quote still waiting goes on to the word after the break, not onto this line's end.
      for (let n = 0; n < mark.length; n++) lines.push([])
      if (mark.length > 1) capital = true
    } else if (sits === 'alone') {
      flush(line)
      line.push(mark)
    } else {
      flush(line)
      if (line.length) line[line.length - 1] += mark
      else line.push(mark)
      if (/[.?!]/.test(mark)) capital = true
    }
  }
  flush(lines[lines.length - 1])
  const result = lines.map((l) => l.join(' '))
  if (result[0]) result[0] = gap + result[0]
  return result
}
