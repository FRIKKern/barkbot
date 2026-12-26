import {appleTouch} from './apple-touch'

/** To be called inside a press. An iPhone says nothing aloud until speech has once been started by a press on this page; every later word is
 *  then free (WebKit, SpeechSynthesis::speak). A bot's answer comes long after the press, so one utterance of no words is started here, and
 *  taken away at once, so that nothing stands before the first answer in the queue. */
export function firstSound(): void {
  if (!appleTouch()) return
  try {
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
    window.speechSynthesis.cancel()
  } catch {}
}
