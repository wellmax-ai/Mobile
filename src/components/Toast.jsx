import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { useSafeArea } from '../utils/safeArea.js'

const ToastContext = createContext(() => {})

const TYPE_STYLE = {
  success: { bg: '#16A34A', icon: CheckCircle2 },
  error: { bg: '#DC2626', icon: AlertTriangle },
  info: { bg: '#0284C7', icon: Info },
  warning: { bg: '#D97706', icon: AlertTriangle }
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)
  const { top } = useSafeArea()

  const show = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    window.clearTimeout(window._wmToastTimer)
    window._wmToastTimer = window.setTimeout(() => setToast(null), 2800)
  }, [])

  const value = useMemo(() => show, [show])
  const style = toast ? TYPE_STYLE[toast.type] || TYPE_STYLE.success : null
  const Icon = style?.icon

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center px-4" style={{ paddingTop: top + 10 }}>
          <div
            className="animate-fade flex max-w-[92%] items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold text-white shadow-lg"
            style={{ background: style.bg }}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
            <span>{toast.message}</span>
          </div>
        </div>
      ) : null}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
