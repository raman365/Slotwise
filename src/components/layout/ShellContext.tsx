import { createContext, useContext } from 'react'

interface ShellApi {
  openNav: () => void
  openSearch: () => void
}

export const ShellContext = createContext<ShellApi>({ openNav: () => {}, openSearch: () => {} })

export const useShell = () => useContext(ShellContext)
