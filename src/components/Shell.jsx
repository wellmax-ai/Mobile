import BottomNav from './BottomNav.jsx'

const NO_NAV_ROUTES = [
  'order',
  'order-create',
  'order-edit',
  'overdue',
  'invoices',
  'stock-check',
  'stock-import',
  'attendance-calendar',
  'payroll',
  'chat-thread',
  'chat-info',
  'profile-edit',
  'content-ops-production',
  'expenses',
  'scan-order'
]

/**
 * App shell: chỉ lo vùng cuộn + bottom navigation.
 * Mỗi màn tự render header riêng giống prototype (một số màn ẩn bottom nav như thiết kế).
 */
export default function Shell({ route, children }) {
  const hideNav = NO_NAV_ROUTES.includes(route)
  const noScroll = route === 'chat-thread'

  return (
    <div className="flex h-full flex-col bg-appbg safe-top">
      <main className={`mx-auto w-full max-w-lg flex-1 ${noScroll ? 'overflow-hidden' : 'overflow-y-auto'} ${hideNav ? 'pb-4' : 'pb-24'}`}>{children}</main>
      {!hideNav ? <BottomNav route={route} /> : null}
    </div>
  )
}
