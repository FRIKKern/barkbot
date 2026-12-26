// The person's own picture where the account is shown: at the foot of the rail and in Settings. With none chosen, or one the
// browser can not open, it is the plain `figure`, as in a gate scene. The button round it has the name, so it says nothing.
import {useContext, useEffect, useRef, useState, type ReactNode} from 'react'
import {MeContext} from './overlays/meContext'

/** `className`: the disc it fills there. */
export function AccountFace({figure, className = ''}: {figure: ReactNode; className?: string}) {
  const {picture} = useContext(MeContext)
  const [broken, setBroken] = useState('')
  const img = useRef<HTMLImageElement>(null)
  // One drawn by the server can have failed before this page listened for it.
  useEffect(() => {
    if (img.current?.complete && !img.current.naturalWidth) setBroken(picture)
  }, [picture])
  if (!picture || broken === picture) return figure
  // Not to be dragged: let go over the message box it would be attached.
  return (
    <span className={`own-face ${className}`.trim()}>
      <img ref={img} src={picture} alt="" draggable={false} onError={() => setBroken(picture)} />
    </span>
  )
}
