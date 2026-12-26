// The person's own name, handed from the page (routes/index.tsx, chat/useMe.ts) to where it is shown.
// A gate scene has no page over it, and shows the captured stand-ins.
import {createContext} from 'react'
import type {MeField, MeShown} from '../../chat/me-rules'

export type MeNow = MeShown & {save: (field: MeField, value: string) => unknown; again: (field: MeField) => unknown; reread: () => unknown}
export const NOBODY: MeNow = {name: '', lines: {}, said: '', save: () => {}, again: () => {}, reread: () => {}}
export const MeContext = createContext<MeNow>(NOBODY)
