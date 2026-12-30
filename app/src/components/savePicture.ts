// Download of a picture, from the viewer (Viewer.tsx) and from a sent picture's own menu (MessageActions.tsx).

/** Keep the whole shown name and append the stored type's extension if the ending is missing or wrong. */
const EXT: Record<string, string> = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'}
export const saveName = (name: string, kind?: string) => {
  if (!kind || !Object.hasOwn(EXT, kind)) return name
  const ext = EXT[kind]
  const lower = name.toLowerCase()
  if (lower.endsWith(`.${ext}`) || (ext === 'jpg' && lower.endsWith('.jpeg'))) return name
  return `${name}.${ext}`
}

/** Saves the picture at `src` under `name`, by the route its <img> loads. */
export const savePicture = (src: string, name: string) => {
  const a = document.createElement('a')
  a.href = src
  a.download = name
  a.click()
}
