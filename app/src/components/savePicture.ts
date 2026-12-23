// Download of a picture, from the viewer (Viewer.tsx) and from a sent picture's own menu (MessageActions.tsx).

/** The name a picture is saved under: its shown name, with the extension of its media type added when the
 *  name has no picture extension, so a nameless picture saves as image.jpg, not "image". */
const EXT: Record<string, string> = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'}
export const saveName = (name: string, kind?: string) => {
  const ext = kind && EXT[kind]
  return ext && !/\.(png|jpe?g|gif|webp)$/i.test(name) ? `${name}.${ext}` : name
}

/** Saves the picture at `src` under `name`, by the route its <img> loads. */
export const savePicture = (src: string, name: string) => {
  const a = document.createElement('a')
  a.href = src
  a.download = name
  a.click()
}
