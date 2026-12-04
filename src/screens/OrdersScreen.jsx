import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Copy, RefreshCcw, Search, ShoppingBag, SlidersHorizontal, Truck } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatMillion, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const STATUS_TABS = [
  { key: '', label: 'Tất cả', countKey: 'all' },
  { key: 'unconfirmed', label: 'Chưa xác nhận', countKey: 'unconfirmed' },
  { key: 'confirmed', label: 'Đã xác nhận', countKey: 'confirmed' },
  { key: 'shipping', label: 'Đang giao', countKey: 'shipping' },
  { key: 'completed', label: 'Hoàn thành', countKey: 'completed' },
  { key: 'returncancel', label: 'Hủy', countKey: 'returnCancel' }
]

const PUSHABLE = ['Draft', 'Ready', 'PendingApproval']

export default function OrdersScreen({ initialStatus = '' }) {
  const { user } = useAuth()
  const toast = useToast()
  const [status, setStatus] = useState(initialStatus)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState([])
  const [counts, setCounts] = useState({})
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [overdueTotal, setOverdueTotal] = useState(null)
  const [pushingId, setPushingId] = useState('')

  const [filterOpen, setFilterOpen] = useState(false)
  const [channels, setChannels] = useState([])
  const [users, setUsers] = useState([])
  const [canFilterStaff, setCanFilterStaff] = useState(true)
  const [filterChannel, setFilterChannel] = useState('')
  const [filterStaff, setFilterStaff] = useState('')

  const requestId = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    api(endpoints.overdue({ page: 1, pageSize: 1 }))
      .then((result) => setOverdueTotal(result?.summary?.total ?? null))
      .catch(() => setOverdueTotal(null))
    api(endpoints.channelsConfig).then((data) => setChannels(Array.isArray(data) ? data : [])).catch(() => {})
    api(endpoints.orderAccessScope)
      .then((scope) => {
        setCanFilterStaff(scope?.canFilterStaff !== false)
        setUsers(Array.isArray(scope?.staff) ? scope.staff.map((name) => ({ name })) : [])
      })
      .catch(() => setUsers([]))
  }, [])

  useEffect(() => {
    setPage(1)
    setItems([])
  }, [status, debounced, filterChannel, filterStaff])

  const load = useCallback(async (nextPage = 1, append = false) => {
    const current = ++requestId.current
    if (nextPage === 1) setLoading(true)
    else setLoadingMore(true)
    setError('')
    try {
      const data = await api(endpoints.orders({
        search: debounced,
        statusGroup: status,
        channel: filterChannel,
        staff: filterStaff,
        page: nextPage,
        pageSize: 20
      }))
      if (current !== requestId.current) return
      const list = data?.items || []
      setItems((previous) => (append ? [...previous, ...list] : list))
      setTotal(data?.total ?? list.length)
      setCounts(data?.statusCounts || {})
      setPage(nextPage)
    } catch (err) {
      if (current !== requestId.current) return
      setError(err?.message || 'Không tải được đơn hàng.')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [debounced, status, filterChannel, filterStaff])

  useEffect(() => {
    load(1, false)
  }, [load])

  const hasMore = useMemo(() => items.length < total, [items.length, total])

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      toast('Đã sao chép mã đơn.', 'success')
    } catch {
      toast('Không sao chép được.', 'warning')
    }
  }

  const pushPos = async (event, order) => {
    event.stopPropagation()
    setPushingId(order.id)
    try {
      const result = await api(endpoints.orderSyncPos(order.id, user.id), { method: 'PUT' })
      toast(result?.message || `Đã đẩy đơn ${order.orderCode} sang POS!`, 'success')
      if (result?.shippingError) toast(result.shippingError, 'warning')
      setItems((previous) => previous.map((item) => (
        item.id === order.id
          ? { ...item, status: result?.order?.status || item.status, statusLabel: 'Đã đồng bộ POS', statusCode: result?.order?.statusCode ?? item.statusCode, tracking: result?.order?.trackingCode || item.tracking }
          : item
      )))
    } catch (err) {
      const message = err?.payload?.message || err?.message || 'Không đẩy được POS.'
      toast(message, 'error')
      if (err?.payload?.warnings?.length) toast(err.payload.warnings[0], 'warning')
    } finally {
      setPushingId('')
    }
  }

  const resetFilter = () => {
    setFilterChannel('')
    setFilterStaff('')
    setStatus('')
    setSearch('')
    setFilterOpen(false)
  }

  return (
    <div className="relative flex flex-col px-4 pb-20 pt-2">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-[20px] font-bold text-ink-900">Đơn hàng</h1>
        <button
          type="button"
          onClick={() => navigate('overdue')}
          className="flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-3 py-1.5 text-[12px] font-bold text-[#DC2626]"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Quá hạn{overdueTotal != null ? ` (${overdueTotal})` : ''}
        </button>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Mã đơn, SĐT, tên khách hàng..."
            className="h-[42px] w-full rounded-xl border border-line bg-white pl-9 pr-3 text-[13px] outline-none focus:border-brand-600"
          />
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-line bg-white text-ink-700"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => load(1, false)} className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-line bg-white text-ink-500">
          <RefreshCcw className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {STATUS_TABS.map((tab) => {
          const count = counts?.[tab.countKey]
          const active = status === tab.key
          return (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => setStatus(tab.key)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                active ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-600'
              }`}
            >
              <span>{tab.label}</span>
              {count !== undefined && count !== null ? (
                <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-ink-600'}`}>
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {loading ? <Loading label="Đang tải đơn hàng…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => load(1, false)} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty icon={ShoppingBag} title="Không tìm thấy đơn hàng" description="Thử thay đổi từ khoá tìm kiếm hoặc bộ lọc trạng thái." />
      ) : null}

      <div className="space-y-3">
        {items.map((order) => {
          const canSync = PUSHABLE.includes(order.status)
          return (
            <Card key={order.id} onClick={() => navigate(`order/${order.id}`)} className="space-y-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="tabular text-[13px] font-extrabold text-ink-900">{order.orderCode}</span>
                <StatusPill status={order.statusLabel} />
              </div>

              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="min-w-0 truncate font-bold text-ink-900">
                  {order.customer} · <span className="tabular font-semibold text-teal-700">{order.phone}</span>
                </span>
                <span className="shrink-0 text-[11.5px] text-ink-400">{order.dateTime || order.date}</span>
              </div>

              <p className="line-clamp-1 text-[12.5px] text-ink-600">{order.product}</p>

              <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
                <div className="min-w-0">
                  <span className="tabular text-[15px] font-extrabold text-brand-600">{formatVND(order.total)}</span>
                  <span className="ml-1.5 truncate text-[11.5px] text-ink-400">· {order.channel || 'Chưa gán kênh'}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {order.tracking ? (
                    <span className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-ink-700">
                      <Truck className="h-3 w-3 text-teal-700" />
                      {order.tracking.length > 10 ? `${order.tracking.slice(0, 9)}…` : order.tracking}
                    </span>
                  ) : null}
                  {canSync ? (
                    <button
                      type="button"
                      onClick={(event) => pushPos(event, order)}
                      disabled={pushingId === order.id}
                      className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11.5px] font-bold text-white disabled:opacity-60"
                    >
                      {pushingId === order.id ? '…' : 'Đẩy POS'}
                    </button>
                  ) : null}
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      {hasMore ? (
        <button
          type="button"
          onClick={() => load(page + 1, true)}
          disabled={loadingMore}
          className="mt-3 w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700 disabled:opacity-50"
        >
          {loadingMore ? 'Đang tải…' : `Tải thêm (${items.length}/${total})`}
        </button>
      ) : total > 0 ? (
        <p className="mt-3 text-center text-[11px] text-ink-400">Đã hiển thị {items.length}/{total} đơn · {formatMillion(items.reduce((sum, item) => sum + Number(item.total || 0), 0))}</p>
      ) : null}

      <button
        type="button"
        onClick={() => navigate('order-create')}
        className="fixed bottom-[94px] right-1/2 z-20 flex h-14 w-14 translate-x-[calc(195px-28px)] items-center justify-center rounded-full bg-brand-600 text-white shadow-xl shadow-brand-600/35"
        aria-label="Tạo đơn hàng"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <Sheet open={filterOpen} title="Lọc đơn hàng nâng cao" onClose={() => setFilterOpen(false)}>
        <div className="space-y-3.5 text-[13px]">
          <div>
            <label className="mb-1.5 block font-semibold text-ink-700">Kênh bán hàng</label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFilterChannel('')}
                className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${!filterChannel ? 'bg-brand-600 text-white' : 'bg-slate-100 text-ink-700'}`}
              >
                Tất cả kênh
              </button>
              {channels.slice(0, 12).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilterChannel(item.name)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${filterChannel === item.name ? 'bg-brand-600 text-white' : 'bg-slate-100 text-ink-700'}`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          {canFilterStaff ? (
            <div>
              <label className="mb-1.5 block font-semibold text-ink-700">Nhân viên phụ trách</label>
              <select
                value={filterStaff}
                onChange={(event) => setFilterStaff(event.target.value)}
                className="h-[44px] w-full rounded-xl border border-line bg-slate-50 px-3 font-medium"
              >
                <option value="">Tất cả nhân viên</option>
                {users.map((item) => (
                  <option key={item.name} value={item.name}>{item.name}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button type="button" onClick={resetFilter} className="h-[46px] rounded-xl border border-line font-bold text-ink-700">
              Đặt lại
            </button>
            <button
              type="button"
              onClick={() => { setFilterOpen(false); load(1, false) }}
              className="h-[46px] rounded-xl bg-brand-600 font-bold text-white"
            >
              Áp dụng
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
