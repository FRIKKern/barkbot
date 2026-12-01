// Get Grok Bot for mobile (account menu > Get Grok Bot for mobile; fixtures/states/oracle-get-mobile.json):
// a 320 x 471 dialog centred over the scrim (Grok Bot 1.3.0; 1.2.3: 401), the app's mark, a code to
// scan in a white frame, three lines, two pills. The oracle's code and its mark are its own art (O2):
// the mark is not drawn, the body's top padding keeps its place (mobile.css).
// A gate scene gives no address and keeps the capture's plain white frame and its words. The live
// page gives its own address (location.origin): BarkBot is a web app, so the frame draws a real code
// of it (qr.ts) that a phone's camera opens, and Open App Store becomes Copy link. On localhost or
// 127.0.0.1 the code is still drawn, and the note says that address only works on this computer.
import {useEffect, useState} from 'react'
import {Icon} from '../Composer'
import {copyText} from '../../chat/share'
import {qrCode} from './qr'

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])

function Code({address}: {address: string}) {
  const dark = qrCode(address)
  if (!dark) return <div className="mobile-code" role="img" aria-label={`${address} (too long for a code)`} />
  const n = dark.length // one square per dark module; the frame's 12 px and two light modules make the quiet zone
  const d = dark.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
  return (
    <div className="mobile-code" role="img" aria-label={`QR code that opens ${address}`}>
      <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width="200" height="200" shapeRendering="crispEdges" aria-hidden="true">
        <path d={d} fill="rgb(0 0 0)" />
      </svg>
    </div>
  )
}

export function GetMobile({onClose, address}: {onClose?: () => void; address?: string}) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEffect(() => {
    if (copied === null) return
    const t = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(t)
  }, [copied])
  const name = address ? 'BarkBot' : 'Grok Bot'
  const local = !!address && LOCAL.has(new URL(address).hostname)
  const note = copied === true ? 'Copied' : copied === false ? 'Could not copy the link' : local ? 'This address only works on this computer' : 'Works on iPhone and Android'
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label={`${name} on your phone`} className="mobile">
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <div className="mobile-body">
          {address ? <Code address={address} /> : <div className="mobile-code" role="img" aria-label="QR code that opens Grok Bot in your phone's app store" />}
          <h2>{name} on your phone</h2>
          <p>{address ? 'Scan with your camera to open BarkBot' : 'Scan with your camera to get the app'}</p>
          {/* The stand-in face runs 3 pt wide on these 27 letters at 0.12px. */}
          <span className="mobile-note" role={address ? 'status' : undefined} style={address ? undefined : {letterSpacing: '0.009px'}}>
            {note}
          </span>
        </div>
        <div className="mobile-foot">
          <button className="mobile-pill" onClick={address ? async () => setCopied(await copyText(address)) : undefined}>
            <span>{address ? 'Copy link' : 'Open App Store'}</span>
          </button>
          <button className="mobile-pill primary" onClick={onClose}>
            <span>Done</span>
          </button>
        </div>
      </div>
    </>
  )
}
