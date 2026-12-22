// The Voice chat card's two pickers (Grok 1.2.3, decision 0010; the Language list's size Grok Bot 1.3.0, decision 0011). Each opens 4 pt above its row's
// button, right edges aligned (fixtures/states/oracle-{voice,language}-picker.json).
// Language: a list that scrolls inside 360 pt with a 7 pt gutter; the picked option carries a check.
// Voice: a dialog, the Speed slider over a grid of voices (VoiceDialog.tsx).
import {useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {languages} from './data'
import {LANGUAGE, fit} from './fit'

// The picker's foot sits 4 pt above its row's top, measured, not a number of the stylesheet's: Hide on
// the Suggested card moves the Voice chat rows up and the picker goes with them. No row on the page
// leaves the stylesheet's captured top. It sets --foot, the top the stylesheet reads (the Voice
// grid too, so a raised dialog stays inside the window). `short` keeps the foot 8 inside a short window.
export function useRowFoot<T extends HTMLElement>(row: string, short = false) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const place = () => {
      const at = document.querySelector(row)?.getBoundingClientRect()
      const el = ref.current
      if (!el || !at || !at.height) return
      el.style.setProperty('--foot', `${short ? Math.min(at.top - 4, innerHeight - 8) : at.top - 4}px`)
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [row, short])
  return ref
}

const check = <Icon d="M3.5 8.5l3 3 6-7" />

// `onPick` hears the option picked; the overlay host closes the picker and the panel's row takes it.
type Props = {picked?: string; onPick?: (value: string) => void}

function Picker({
  kind,
  label,
  options,
  picked,
  onPick,
}: {
  kind: string
  label: string
  options: string[]
  picked: string
  onPick?: (value: string) => void
}) {
  const [value, setValue] = useState(picked)
  const root = useRowFoot<HTMLDivElement>(`.pick [role=combobox][aria-label="${label}"]`)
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
    <div ref={root} role="presentation" className={`pop picker ${kind}`}>
      <div className="picker-scroll">
        <div role="listbox" aria-label={label} className="listbox" onKeyDown={onKeyDown}>
          {options.map((o) => (
            <div
              key={o}
              role="option"
              aria-selected={o === value}
              tabIndex={-1}
              className="option"
              onClick={() => {
                setValue(o)
                onPick?.(o)
              }}
            >
              <span className="option-text">
                <div>
                  <span style={fit(LANGUAGE, o)}>{o}</span>
                </div>
              </span>
              {o === value && <span className="option-check">{check}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// It opens on the oracle's captured pick unless told otherwise.
export const LanguagePicker = ({picked = 'Auto-detect', onPick}: Props) => (
  <Picker kind="language-picker" label="Language" options={languages} picked={picked} onPick={onPick} />
)
