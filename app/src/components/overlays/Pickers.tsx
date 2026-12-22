// The Voice window's place (useRowFoot) and its Language list. 1.11.1 has Language inside the window
// (decision 0014) and its open list was not recorded, so the list is 1.3.0's (oracle-language-picker,
// decision 0011): it scrolls inside 360 pt with a 7 pt gutter, the picked option carries a check, and it
// opens 4 pt above its button, right edges aligned (styles/overlays.css). VoiceDialog.tsx opens and closes it.
import {useLayoutEffect, useRef, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {languages} from './data'
import {LANGUAGE, fit} from './fit'

// The window's foot sits 4 pt above its row's top, measured, not a number of the stylesheet's: Hide on the
// Suggested card moves the Voice row up and the window goes with it. No row on the page leaves the
// stylesheet's captured top. It sets --foot, the top the stylesheet reads (the voice grid and the
// Language list too, so a raised window stays inside the page), kept 8 inside a short page's bottom and
// never above LEAST: a scrolled panel can hold the row near its top, and there the window would
// have no room for a voice, so it hangs lower and lies over its row. It goes with its row as the panel scrolls, and is
// done (`gone`) once the row is out of sight: under the panel's tabs, or below the window.
const LEAST = 250 // 62.5 of Speed, a row and a half of voices, 41 of Language, 8 over it
export function useRowFoot<T extends HTMLElement>(row: string, gone?: () => void) {
  const ref = useRef<T>(null)
  const done = useRef(gone)
  done.current = gone
  useLayoutEffect(() => {
    const place = () => {
      const at = document.querySelector(row)?.getBoundingClientRect()
      const el = ref.current
      if (!el || !at || !at.height) return
      el.style.setProperty('--foot', `${Math.min(Math.max(at.top - 4, LEAST), innerHeight - 8)}px`)
    }
    place()
    addEventListener('resize', place)
    // Only what holds the row: the voices scroll too.
    const scrolled = (e: Event) => {
      const el = document.querySelector(row)
      if (!el || !(e.target as Node).contains(el)) return
      const at = el.getBoundingClientRect(), tabs = el.closest('.details-body')?.querySelector('.tabs-row')
      if (at.bottom <= (tabs?.getBoundingClientRect().bottom ?? 0) || at.top >= innerHeight) done.current?.()
      else place()
    }
    addEventListener('scroll', scrolled, true)
    return () => {
      removeEventListener('resize', place)
      removeEventListener('scroll', scrolled, true)
    }
  }, [row])
  return ref
}

const check = <Icon d="M3.5 8.5l3 3 6-7" />

// `id`: the list's, which its button names (aria-controls). `onPick` hears the option picked.
export function LanguagePicker({id, picked = 'Auto-detect', onPick}: {id?: string; picked?: string; onPick?: (value: string) => void}) {
  // Page Up and Page Down move the focus a screenful (the rows the scroll box shows, less one), to
  // the first or last row when nearer; focus() keeps the row in view. The host's other keys stay.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'PageDown' && e.key !== 'PageUp') return
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=option]')]
    const at = rows.indexOf(e.target as HTMLElement)
    if (at < 0) return
    e.preventDefault()
    const view = e.currentTarget.closest('.picker-scroll')?.clientHeight ?? 0
    const row = rows[at].offsetHeight || 1
    const page = Math.max(1, Math.floor(view / row) - 1)
    rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'PageDown' ? page : -page)))]?.focus()
  }
  return (
    <div role="presentation" className="pop language-picker">
      <div className="picker-scroll">
        <div id={id} role="listbox" aria-label="Language" className="listbox" onKeyDown={onKeyDown}>
          {languages.map((o) => (
            <div key={o} role="option" aria-selected={o === picked} tabIndex={-1} className="option" onClick={() => onPick?.(o)}>
              <span className="option-text">
                <div>
                  <span style={fit(LANGUAGE, o)}>{o}</span>
                </div>
              </span>
              {o === picked && <span className="option-check">{check}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
