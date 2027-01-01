// Get Grok Bot for mobile (account menu > Get Grok Bot for mobile; fixtures/states/oracle-get-mobile.json):
// a 320 x 471 dialog centred over the scrim (Grok Bot 1.3.0; 1.2.3: 401), the app's mark, a code to
// scan in a white frame, three lines, two pills. The oracle's code and its mark are its own art (O2):
// each is a plain square at its captured box (Art), never the picture: the mark's in the body's top
// padding (markArt, from the body's outer edge: span 333), and in a gate scene the code's inside the
// frame (codeArt, from the frame's: svg 339). check.mjs holds both boxes to the capture
// (scripts/lib/mobile-art.mjs); scripts/lib/mobile-pictures.mjs draws them.
// The live page passes its own address: BarkBot is a web app, so the frame holds a QR code of it
// (qr.ts) that a phone's camera opens, and Copy link copies it; on localhost a quiet line says the
// address opens on this computer only. If the address won't fit, offer Copy link without a frame.
// Copy link copies without the clipboard API too and says
// Copied, or Could not copy, for 2 s (copied.ts). A gate scene passes none: the white frame of the
// same size holds the code's plain square, and Open App Store opens nothing (0005):
// a press says 'Open App Store is not in BarkBot yet' in the quiet line, where Copied shows.
// scripts/lib/mobile-code.mjs holds both.
// In a window too low for all of it the middle scrolls, and is a Tab stop then (scrolls.ts).
import {useMemo, useState} from 'react'
import {Icon} from '../Composer'
import {qrCode} from './qr'
import {useCopy} from './copied'
import {Art} from './Art'
import {useScrolls} from './scrolls'

// left, top, width (square) from the holder's outer edge, as oracle-get-mobile draws them.
const markArt = [135, 24, 50]
const codeArt = [12, 12, 200]

function Code({m}: {m: boolean[][]}) {
  const d = m.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
  // A four-module quiet zone, as the standard asks, inside the white frame.
  return (
    <svg viewBox={`-4 -4 ${m.length + 8} ${m.length + 8}`} width="224" height="224" shapeRendering="crispEdges" aria-hidden="true">
      <path d={d} fill="rgb(0 0 0)" />
    </svg>
  )
}

export function GetMobile({onClose, address}: {onClose?: () => void; address?: string}) {
  const [said, copy] = useCopy()
  const [noted, setNoted] = useState(false)
  const {box, scrolls} = useScrolls()
  const matrix = useMemo(() => address ? qrCode(address) : null, [address])
  const copyOnly = !!address && !matrix
  const region = copyOnly ? 'How to open BarkBot' : 'The code and how to use it'
  // Let the dialog and its body shrink together when there is no frame.
  const size = copyOnly ? {height: 'auto'} : undefined
  const local = !!address && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(address).hostname)
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="BarkBot on your phone" className="mobile" style={size}>
        <button aria-label="Close dialog" className="mobile-close" onClick={onClose}>
          <span>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </span>
        </button>
        <div ref={box} className="mobile-body" style={size} {...(scrolls ? {tabIndex: 0, role: 'region', 'aria-label': region} : {})}>
          <Art box={markArt} className="mobile-mark" />
          {matrix ? (
            <div className="mobile-code" role="img" aria-label={`QR code that opens ${address}`}>
              <Code m={matrix} />
            </div>
          ) : address ? null : (
            <div className="mobile-code" role="img" aria-label="Where the QR code stands">
              <Art box={codeArt} className="mobile-code-art" />
            </div>
          )}
          <h2>BarkBot on your phone</h2>
          <p>{matrix ? 'Scan with your camera to open BarkBot' : address ? 'Copy the link to open BarkBot' : 'Scan with your camera to get the app'}</p>
          {/* The stand-in face runs 3 pt wide on these 27 letters at 0.12px. */}
          <span className="mobile-note" role={address || noted ? 'status' : undefined} style={{letterSpacing: '0.009px'}}>
            {said ?? (noted ? 'Open App Store is not in BarkBot yet' : local ? 'This address opens on this computer only' : 'Works on iPhone and Android')}
          </span>
        </div>
        <div className="mobile-foot">
          {address ? (
            <button className="mobile-pill" aria-label="Copy link" onClick={() => void copy(address)}>
              {/* The status can be below the fold for the whole two seconds. */}
              <span>{scrolls && said ? said : 'Copy link'}</span>
            </button>
          ) : (
            <button className="mobile-pill" onClick={() => setNoted(true)}>
              <span>Open App Store</span>
            </button>
          )}
          <button className="mobile-pill primary" onClick={onClose}>
            <span>Done</span>
          </button>
        </div>
      </div>
    </>
  )
}
