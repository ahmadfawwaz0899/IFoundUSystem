// Demo mode ("Show all scores") preference for the FYP presentation (Section 11).
// Stored in localStorage and synced across Menu Settings and the Scan Results page.
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'ifoundu-demo-show-all'
const listeners = new Set<() => void>()

export function getShowAllScores(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setShowAllScores(value: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'true' : 'false')
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  for (const listener of listeners) listener()
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

export function useShowAllScores(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(subscribe, getShowAllScores, () => false)
  return [value, setShowAllScores]
}
