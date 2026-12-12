// A Copy button's word (Get mobile's Copy link, Support's Copy version, Settings' Copy npm run host):
// copies through copyText (the clipboard API, else the hidden textarea and the copy command, so a page
// over plain http copies too, chat/share.ts), then says Copied, or Could not copy when both ways fail,
// for 2 s. The fallback's textarea takes the focus; it goes back to what had it.
import {useEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {copyText} from '../../chat/share'

export type Said = 'Copied' | 'Could not copy' | null

export function useCopy(): [Said, (text: string) => Promise<void>] {
  const [said, setSaid] = useState<Said>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef(Promise.resolve())
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])
  const copy = async (text: string) => {
    const at = document.activeElement
    const ok = await copyText(text)
    if (at instanceof HTMLElement && at !== document.body && at.isConnected && document.activeElement !== at) at.focus()
    // Give each completed copy its own live-region update, even when results arrive together.
    pending.current = pending.current.then(async () => {
      if (!mounted.current) return
      if (timer.current !== undefined) {
        clearTimeout(timer.current)
        flushSync(() => setSaid(null))
        // Leave one frame empty before putting the message back.
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        if (!mounted.current) return
      }
      flushSync(() => setSaid(ok ? 'Copied' : 'Could not copy'))
      timer.current = setTimeout(() => {
        flushSync(() => setSaid(null))
        timer.current = undefined
      }, 2000)
    })
    return pending.current
  }
  return [said, copy]
}
