// A bot name with nothing to see: only white space, control or format characters (U+200B and the like,
// which trim() keeps), or characters Unicode marks as drawing nothing (Default_Ignorable_Code_Point: the
// Hangul fillers U+3164, U+115F, U+1160 and U+FFA0, the combining grapheme joiner U+034F, a variation
// selector on its own). Before, those passed: a name of U+3164 alone turned Create on and saved a bot
// whose tile, header and switcher row showed no name. Create and the Bot name field take such a name as
// empty (parts.tsx), and the server refuses it before anything is written (server/bots.ts savableName),
// by this one rule. A name with something to see keeps them: "❤️" (U+2764 U+FE0F) is not blank.
// No imports, so scripts/blank-filler-names.test.mjs runs it in Node as it is.
const NOTHING_TO_SEE = /[\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu

export const blankName = (name: string) => !name.replace(NOTHING_TO_SEE, '')
