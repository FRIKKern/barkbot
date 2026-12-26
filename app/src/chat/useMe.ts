// The person's own name and picture on the open page: read with it, saved as they change them, and the same in every open window.
// They live above the open bot and above Settings, so a save goes on, and says so if it fails, once Settings is closed.
import {useEffect, useRef, useState} from 'react'
import {inOrder} from './in-order'
import {loadMe, saveMe} from './me'
import {ME_FIELDS, meSaver, type Me, type MeShown} from './me-rules'
import {ownPicture} from './own-picture'
import type {MeNow} from '../components/overlays/meContext'

// Said to the other open windows when something was kept: that, and nothing of what it is.
const ME_CHANNEL = 'barkbot.me'

export function useMe({readFailed, ...me}: Me & {readFailed?: string}): MeNow & {line: string | null} {
  const [now, setNow] = useState<MeShown>(() => ({...me, lines: {}, unread: readFailed, said: ''}))
  const channel = useRef<BroadcastChannel | null>(null)
  const saver = useRef<ReturnType<typeof meSaver> | null>(null)
  saver.current ??= meSaver(now, {
    save: (field, value) => inOrder(`me:${field}`, () => saveMe({data: {field, value}})),
    read: () => loadMe(),
    show: setNow,
    tell: () => channel.current?.postMessage('kept'),
  })
  const {save, again, reread, choose, remove, forget} = saver.current
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const bc = (channel.current = new BroadcastChannel(ME_CHANNEL))
    bc.onmessage = () => void saver.current?.hear()
    return () => {
      bc.close()
      channel.current = null
    }
  }, [])
  // The page's own line, for a save that failed after Settings was closed. A refused file is no failed save: Settings alone says it.
  const line = ME_FIELDS.map((f) => now.lines[f]?.text).find(Boolean) ?? null
  return {...now, save, again, reread, choose: (file) => choose(() => ownPicture(file)), remove, forget, line}
}
