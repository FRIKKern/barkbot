// Closing or reloading asks first while a bot's name would be lost, as over its description (useDescribe.ts): still in the
// Bot name field, on its way, or not saved. The field saves when it is left (Details.tsx BotName) and a page that goes leaves no
// field, so it is left here: what is in it is on its way if the person stays. An untouched or empty field saves nothing.
import {useEffect, useRef} from 'react'

const FIELD = '.who-name'

/** `unsaved`: whether a name of these bots would be lost now (rename-again.ts renamers). `ids`: the bots in the page's list. */
export function useNamesLeave(unsaved: (ids: string[]) => boolean, ids: string[]): void {
  const now = useRef({unsaved, ids})
  now.current = {unsaved, ids}
  useEffect(() => {
    const stay = (e: BeforeUnloadEvent) => {
      const field = document.querySelector<HTMLInputElement>(FIELD)
      if (field && field === document.activeElement) field.blur()
      if (!now.current.unsaved(now.current.ids)) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [])
}
