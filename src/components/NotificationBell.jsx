import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { formatDateTime } from '../utils/format.js'
import { Sheet, Empty } from './ui.jsx'
import { navigate } from '../utils/router.js'

/** Chuông thông báo dùng chung (mở bottom sheet danh sách thông báo). */
export default function NotificationBell({ className = '' }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user?.id) return undefined
    let cancelled = false
    const load = async () => {
      try {
        const [list, count] = await Promise.all([
          api(endpoints.notifications(user.id)).catch(() => []),
          api(endpoints.unreadCount(user.id)).catch(() => null)
        ])
        if (cancelled) return
        setItems(Array.isArray(list) ? list : [])
        setUnread(count?.count ?? count?.unread ?? (Array.isArray(list) ? list.filter((n) => !n.isRead).length : 0))
      } catch {
        /* im lặng */
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [user?.id, open])

  const openItem = async (item) => {
    setOpen(false)
    try {
      await api(`/api/notifications/${item.id}/read`, { method: 'PUT' })
    } catch {
      /* bỏ qua */
    }
    if (item.targetModule === 'attendance') navigate('attendance-review')
    else if (item.targetModule === 'leave-requests') navigate(item.targetId ? `leave-requests?id=${item.targetId}` : 'leave-requests')
    else if (item.targetModule === 'sales-dashboard') navigate('attendance')
    else if (item.channelId) navigate(`chat-thread/${item.channelId}?kind=omni`)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink-700 shadow-soft ${className}`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 ? (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      <Sheet open={open} title="Thông báo" onClose={() => setOpen(false)}>
        {items.length === 0 ? (
          <Empty title="Chưa có thông báo" description="Thông báo đơn hàng, chấm công và chat sẽ xuất hiện ở đây." />
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <button key={item.id} type="button" onClick={() => openItem(item)} className="w-full rounded-xl border border-line bg-white p-3 text-left">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-[13px] font-semibold ${item.isRead ? 'text-ink-600' : 'text-ink-900'}`}>{item.title}</p>
                  {!item.isRead ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-600" /> : null}
                </div>
                {item.body ? <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-500">{item.body}</p> : null}
                <p className="mt-1 text-[11px] text-ink-400">{formatDateTime(item.createdAt)}</p>
              </button>
            ))}
          </div>
        )}
      </Sheet>
    </>
  )
}
