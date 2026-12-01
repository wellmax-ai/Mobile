import { useEffect, useState } from 'react'

export function navigate(path) {
  const next = path.startsWith('#') ? path : `#/${String(path).replace(/^\/+/, '')}`
  if (window.location.hash === next) return
  window.location.hash = next
}

export function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/dashboard')

  useEffect(() => {
    const handler = () => setHash(window.location.hash || '#/dashboard')
    window.addEventListener('hashchange', handler)
    return () => window.removeEventListener('hashchange', handler)
  }, [])

  const raw = hash.replace(/^#\/?/, '')
  const [pathname, queryString = ''] = raw.split('?')
  const segments = pathname.split('/').filter(Boolean)
  const params = Object.fromEntries(new URLSearchParams(queryString))

  return {
    hash,
    path: pathname,
    route: segments[0] || 'dashboard',
    param: segments[1] ? decodeURIComponent(segments[1]) : '',
    params
  }
}
