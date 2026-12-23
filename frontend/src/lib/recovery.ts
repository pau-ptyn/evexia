import { createContext, useContext } from 'react'

export type ShowRecovery = (code: string, next?: string) => void
export const RecoveryContext = createContext<ShowRecovery>(() => {})
/** Shows a new recovery code in place of every page until the person says it is saved. */
export const useShowRecovery = () => useContext(RecoveryContext)
