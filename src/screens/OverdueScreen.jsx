import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Compass, Map as MapIcon, MapPin, RefreshCcw, Search } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { ERP_STATUS, formatNumber, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const REGIONS = [
  {
    key: '',
    label: 'Tổng quá hạn',
    field: 'total',
    icon: AlertTriangle,
    card: 'bg-[#FEE2E2] border-[#FCA5A5]',
    iconBox: 'bg-white/70 text-[#DC2626]',
    value: 'text-[#DC2626]',
    labelClass: 'text-[#B91C1C]'
  },
  {
    key: 'hanoi',
    label: 'Hà Nội',
    field: 'hanoi',
    icon: MapPin,
    card: 'bg-[#FEF3C7] border-[#FCD34D]',
    iconBox: 'bg-white/70 text-[#B45309]',
    value: 'text-[#B45309]',
    labelClass: 'text-[#92400E]',
    note: '3 ngày'
  },
  {
    key: 'north',
    label: 'Phía Bắc',
    field: 'north',
    icon: Compass,
    card: 'bg-[#E0F2FE] border-[#7DD3FC]',
    iconBox: 'bg-white/70 text-[#0369A1]',
    value: 'text-[#0369A1]',
    labelClass: 'text-[#075985]',
    note: '4 ngày'
  },
  {
    key: 'centralSouth',
    label: 'Trung/Nam',
    field: 'centralSouth',
    icon: MapIcon,
    card: 'bg-[#F3E8FF] border-[#D8B4FE]',
    iconBox: 'bg-white/70 text-[#7C3AED]',
    value: 'text-[#7C3AED]',
    labelClass: 'text-[#6D28D9]',
    note: '6 ngày'
  }
]

export default function OverdueScreen() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [region, setRegion] = useState('')
  const [statusOrder, setStatusOrder] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async (nextPage = 1, append = false) => {
    setLoading(!append)
    setError('')
    try {
      const result = await api(endpoints.overdue({ search: debounced, page: nextPage, pageSize: 20 }))
      setData((previous) => (
        append && previous
          ? { ...result, items: [...(previous.items || []), ...(result.items || [])] }
          : result
      ))
      setPage(nextPage)
    } catch (err) {
      setError(err?.status === 403 ? 'Bạn không có quyền xem đơn quá hạn vận chuyển.' : err?.message || 'Không tải được danh sách.')
    } finally {
      setLoading(false)
    }
  }, [debounced])

  useEffect(() => {
    load(1)
  }, [load])

  const items = useMemo(() => {
    const list = data?.items || []
    return region ? list.filter((item) => item.region === region) : list
  }, [data, region])

  const syncSpx = async () => {
    const ids = items.map((item) => item.id)
    if (!ids.length) return
    setSyncing(true)
    try {
      const result = await api(endpoints.overdueSync, { method: 'POST', body: { orderIds: ids } })
      toast(result?.message || 'Đã đồng bộ SPX trang hiện tại.', result?.failed ? 'warning' : 'success')
      await load(1)
    } catch (err) {
      toast(err?.message || 'Không đồng bộ được SPX.', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const changeStatus = async (key) => {
    if (!statusOrder) return
    setBusy(true)
    try {
      await api(endpoints.orderStatus(statusOrder.id), { method: 'PUT', body: { status: key } })
      toast(`Đơn #${statusOrder.orderCode} → ${ERP_STATUS.find((item) => item.key === key)?.label || key}`)
      setStatusOrder(null)
      await load(1)
    } catch (err) {
      toast(err?.message || 'Không đổi được trạng thái.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const summary = data?.summary
  const canLoadMore = data && (data.items || []).length < (data.total || 0)

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-2">
      <ScreenHeader
        title="Quá hạn vận chuyển"
        right={
          <button type="button" onClick={syncSpx} disabled={syncing} className="flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-60">
            <RefreshCcw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Đang sync…' : 'Đồng bộ SPX'}
          </button>
        }
      />

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã đơn, SĐT, khách…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {REGIONS.map((item) => {
          const active = region === item.key
          const value = summary?.[item.field] ?? 0
          const Icon = item.icon
          return (
            <button
              key={item.key || 'all'}
              type="button"
              onClick={() => setRegion(item.key)}
              className={`relative overflow-hidden rounded-xl border px-2.5 py-2 text-left shadow-card transition ${item.card} ${
                active ? 'ring-2 ring-current ring-offset-1' : 'opacity-95'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`text-[11px] font-semibold ${item.labelClass}`}>{item.label}</span>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${item.iconBox}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className={`tabular mt-0.5 text-[18px] font-extrabold leading-tight ${item.value}`}>{formatNumber(value)}</div>
              <div className={`text-[10.5px] font-medium ${item.labelClass} opacity-80`}>
                {item.note ? `${item.note} · ` : ''}Đơn quá hạn
              </div>
            </button>
          )
        })}
      </div>

      {loading ? <Loading label="Đang tải đơn quá hạn…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => load(1)} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty title="Không có đơn quá hạn" description="Tất cả đơn đang trong thời gian giao cho phép." />
      ) : null}

      <div className="space-y-3">
        {items.map((order) => (
          <div key={order.id} className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => navigate(`order/${order.id}`)} className="tabular text-[15px] font-extrabold text-teal-700 underline">
                #{order.orderCode}
              </button>
              <span className="tabular rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#DC2626]">
                +{order.overdueDays} ngày quá hạn
              </span>
            </div>

            <div className="flex items-center justify-between text-[12.5px]">
              <span className="min-w-0 truncate font-bold text-ink-900">
                {order.customerName} · <span className="font-medium text-ink-600">{order.phone}</span>
              </span>
              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-ink-700">
                {order.regionLabel} · {order.thresholdDays} ngày
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
              {order.trackingCode ? (
                <a
                  href={order.trackingUrl || `https://spx.vn/track?${order.trackingCode}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-ink-700"
                >
                  <span className="shrink-0 font-bold text-brand-600">{order.carrier || 'ĐVVC'}:</span>
                  <span className="truncate">{order.trackingCode}</span>
                  <span className="text-ink-400">↗</span>
                </a>
              ) : (
                <span className="text-[11.5px] text-ink-400">Chưa có mã vận đơn</span>
              )}
              <button type="button" onClick={() => setStatusOrder(order)} className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-[11.5px] font-bold text-white">
                Đổi trạng thái
              </button>
            </div>

            <div className="flex items-center justify-between">
              <StatusPill status={order.statusLabel} />
              <span className="tabular text-[13.5px] font-extrabold text-ink-900">{formatVND(order.totalAmount)}</span>
            </div>
          </div>
        ))}
      </div>

      {canLoadMore ? (
        <button type="button" onClick={() => load(page + 1, true)} className="w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700">
          Tải thêm
        </button>
      ) : null}

      <Sheet open={Boolean(statusOrder)} title={`Cập nhật nhanh trạng thái đơn #${statusOrder?.orderCode || ''}`} onClose={() => setStatusOrder(null)}>
        <div className="grid grid-cols-2 gap-2">
          {ERP_STATUS.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              onClick={() => changeStatus(item.key)}
              className="rounded-xl border border-line p-2.5 text-left text-[12.5px] font-semibold text-ink-800 hover:border-brand-600 hover:bg-brand-50"
            >
              {item.label}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  )
}
