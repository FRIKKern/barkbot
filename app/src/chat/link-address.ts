// A markdown link's or picture's (address), for the plain words of a reply (hover preview and
// notification, previews.ts plainText; voice chat, speak.ts plainWords). A balanced (...) inside it is
// part of it, as the transcript reads it (Transcript.tsx MD_LINK), so [words](https://en.wikipedia.org/wiki/Foo_(bar))
// leaves no ")" behind; an address with an unbalanced ( reads to its first ) as before.
const LINK_ADDRESS = String.raw`(?:\((?:[^()]|\([^()]*\))*\)|\([^)]*\))`

/** ![words](address): $1 is the words. */
export const PICTURE = new RegExp(String.raw`!\[([^\]]*)\]${LINK_ADDRESS}`, 'g')
/** [words](address): $1 is the words. */
export const LINKED = new RegExp(String.raw`\[([^\]]+)\]${LINK_ADDRESS}`, 'g')
