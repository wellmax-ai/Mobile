import { useEffect, useState } from 'react'
import { Clock3, LayoutDashboard, LayoutGrid, MessageCircle, ShoppingBag } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { api, endpoints } from '../api/client.js'
import { cls } from '../utils/format.js'
import { navigate } from '../utils/router.js'
import { useSafeArea } from '../utils/safeArea.js'

const TABS = [
  { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard, routes: ['dashboard'] },
  { key: 'orders', label: 'Đơn hàng', icon: ShoppingBag, routes: ['orders', 'order', 'order-create', 'order-edit', 'overdue'], badgeKey: 'orders' },
  { key: 'attendance', label: 'Chấm công', icon: Clock3, routes: ['attendance', 'attendance-calendar', 'attendance-review', 'payroll'], highlight: true },
  { key: 'chat', label: 'Chat', icon: MessageCircle, routes: ['chat'], badgeKey: 'chat' },
  { key: 'more', label: 'Thêm', icon: LayoutGrid, routes: ['more', 'invoices', 'stock-check', 'stock-import'] }
]

export default function BottomNav({ route }) {
  const { user } = useAuth()
  const { bottom } = useSafeArea()
  const [chatUnread, setChatUnread] = useState(0)
  const [orderBadge, setOrderBadge] = useState(0)

  useEffect(() => {
    if (!user?.id) return undefined
    let cancelled = false

    const load = async () => {
      try {
        const [omni, channels, orders] = await Promise.all([
          api(endpoints.omniBootstrap(user.id)).catch(() => null),
          api(endpoints.channels(user.id)).catch(() => null),
          api(endpoints.orders({ statusGroup: 'unconfirmed', page: 1, pageSize: 1 })).catch(() => null)
        ])
        if (cancelled) return
        const omniUnread = (omni?.conversations || []).reduce((sum, item) => sum + (item.unread || 0), 0)
        const channelUnread = (Array.isArray(channels) ? channels : []).reduce((sum, item) => sum + (item.unreadCount || 0), 0)
        setChatUnread(omniUnread + channelUnread)
        setOrderBadge(orders?.total || 0)
      } catch {
        /* im lặng */
      }
    }

    load()
    const timer = setInterval(load, 90000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [user?.id])

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur" style={{ paddingBottom: bottom }}>
      <div className="mx-auto flex max-w-lg items-stretch justify-between px-2 pb-1 pt-1.5">
        {TABS.map((tab) => {
          const active = tab.routes.includes(route)
          const Icon = tab.icon
          const highlight = tab.highlight === true
          const badge = tab.badgeKey === 'chat' ? chatUnread : tab.badgeKey === 'orders' ? orderBadge : 0
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => navigate(tab.key)}
              className={cls(
                'relative flex min-w-[60px] flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] transition',
                highlight ? (active ? 'text-brand-700' : 'text-brand-600') : (active ? 'text-brand-600' : 'text-ink-400'),
                highlight ? 'pt-0 pb-1' : 'py-1'
              )}
            >
              <span className={highlight
                ? `relative -mt-5 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-white ${active ? 'bg-brand-700' : 'bg-brand-600'}`
                : 'relative'}>
                <Icon
                  className={cls(highlight ? 'h-6 w-6 text-white' : 'h-5 w-5', !highlight && (active ? 'text-brand-600' : 'text-ink-400'))}
                  strokeWidth={highlight ? 2.4 : active ? 2.4 : 1.8}
                />
                {badge > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-extrabold text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
              </span>
              <span className={highlight ? 'font-extrabold text-brand-700' : active ? 'font-bold' : 'font-medium'}>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
