// The person's own name and picture, handed from the page (routes/index.tsx, chat/useMe.ts) to where they are shown.
// A gate scene has no page over it, and shows the captured stand-ins.
import {createContext} from 'react'
import type {MeField, MeShown} from '../../chat/me-rules'

export type MeNow = MeShown & {
  save: (field: MeField, value: string) => unknown
  again: (field: MeField) => unknown
  reread: () => unknown
  /** A file chosen as the picture; the picture taken away; the line of a refused file read. */
  choose: (file: Blob) => unknown
  remove: () => unknown
  forget: () => unknown
}
export const NOBODY: MeNow = {name: '', picture: '', lines: {}, said: '', save: () => {}, again: () => {}, reread: () => {}, choose: () => {}, remove: () => {}, forget: () => {}}
export const MeContext = createContext<MeNow>(NOBODY)
