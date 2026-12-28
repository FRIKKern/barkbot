// The Enter that takes a Japanese, Chinese or Korean word from an input method, and the Escape that drops it, are the input method's
// own. Every browser says so with `isComposing`, which each field and shortcut here asks. Safari up to 26 ends the word first and sends
// the key after it, `isComposing` false (webkit.org/b/165004): Enter sent the half-written message. The key is still marked there, by the
// old keyCode 229. Such a key goes no further than the window: one place, before every listener of the page, for all of them.

/** Runs in the document's head (__root.tsx), so it hears a key before anything the page adds later. Safari only: no other browser has
 *  GestureEvent, and nothing changes there. The browser's own use of the key is left alone. */
export const COMPOSED_SCRIPT = `try{if('GestureEvent' in window)window.addEventListener('keydown',function(e){if(e.keyCode===229&&!e.isComposing&&(e.key==='Enter'||e.key==='Escape'))e.stopImmediatePropagation()},true)}catch(e){}`
