import { useEffect } from 'react'

// This adapter assumes one mounted owner of the document title.
export function useDocumentTitle(title: string) {
  // @sync Browser title. Restore the previous value on unmount or change.
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])
}
