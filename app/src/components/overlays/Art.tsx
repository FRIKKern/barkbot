// A plain square where the oracle draws a picture (an app's logo, the promo's art, the owner's photo)
// at its captured box: left, top, width and height (a square when no height is given) from its
// holder's outer edge (O2: never the picture itself). The holder is position: relative and cuts it.
// .ca-art (styles/views.css) steps back by a tile's 0.5 border; a holder with none sets margin 0.
// `className` adds a holder's own look (settings.css: set-art, set-logo, set-photo-art).
export const Art = ({box: [left, top, width, height = width], dark, className}: {box: number[]; dark?: boolean; className?: string}) => (
  <span className={['ca-art', dark && 'ca-art-dark', className].filter(Boolean).join(' ')} style={{left, top, width, height}} />
)
