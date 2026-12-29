import { useState } from 'react'

export type HostHide = (path: string, kind: 'file' | 'folder') => void | Promise<void>

/** Each menu belongs to one tree and the grant it opened with. */
export function useMenuHide(hide: HostHide | undefined) {
  const [opened] = useState(() => hide)
  return hide === opened ? opened : undefined
}
