// Download of a picture, from the viewer (Viewer.tsx) and from a sent picture's own menu (MessageActions.tsx).

const EXT: Record<string, string> = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'}
// Keep the sent name and append the stored format if needed. Shrinking a WebP can produce a PNG.
export const saveName = (name: string, kind?: string) => {
  const ext = kind && EXT[kind]
  const lower = name.toLowerCase()
  if (!ext || lower.endsWith(`.${ext}`) || (ext === 'jpg' && lower.endsWith('.jpeg'))) return name
  return `${name}.${ext}`
}

/** Saves the picture at `src` under `name`, by the route its <img> loads. */
export const savePicture = (src: string, name: string) => {
  const a = document.createElement('a')
  a.href = src
  a.download = name
  a.click()
}
