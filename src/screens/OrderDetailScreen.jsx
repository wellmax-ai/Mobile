import { useCallback, useEffect, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Copy, MapPin, PhoneCall, RefreshCcw, Truck } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, Loading, Sheet, StatusPill } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { ERP_STATUS, formatDateTime, formatNumber, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const PUSHABLE = ['Draft', 'Ready', 'PendingApproval', 'Nháp', 'Chưa xác nhận', 'Chờ duyệt']

export default function OrderDetailScreen({ orderId }) {
  const { user } = useAuth()
  const toast = useToast()
  const [order, setOrder] = useState(null)
  const [shipping, setShipping] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusOpen, setStatusOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const detail = await api(endpoints.order(orderId))
      setOrder(detail)
      api(`/api/erp/orders/${orderId}/shipping-state`)
        .then((data) => setShipping(data?.shipping || null))
        .catch(() => setShipping(null))
    } catch (err) {
      setError(err?.message || 'Không tải được đơn hàng.')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    load()
  }, [load])

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      toast(`Đã sao chép mã đơn ${value}`, 'info')
    } catch {
      toast('Không sao chép được.', 'warning')
    }
  }

  const changeStatus = async (key) => {
    setBusy(true)
    try {
      const result = await api(endpoints.orderStatus(orderId), { method: 'PUT', body: { status: key } })
      toast('Đã chuyển trạng thái đơn.', 'success')
      setStatusOpen(false)
      if (result?.shippingError) toast(result.shippingError, 'warning')
      await load()
    } catch (err) {
      toast(err?.message || 'Không đổi được trạng thái.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const syncPos = async () => {
    setBusy(true)
    try {
      const result = await api(endpoints.orderSyncPos(orderId, user.id), { method: 'PUT' })
      toast(result?.message || 'Đã đẩy sang POS.', 'success')
      if (result?.shippingError) toast(result.shippingError, 'warning')
      await load()
    } catch (err) {
      toast(err?.payload?.message || err?.message || 'Không đẩy được POS.', 'error')
      if (err?.payload?.warnings?.length) toast(err.payload.warnings[0], 'warning')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loading label="Đang tải chi tiết đơn…" />
  if (error) return <div className="p-4"><ErrorBox message={error} onRetry={load} /></div>
  if (!order) return null

  const tracking = order.tracking || ''
  const trackingUrl = tracking
    ? (tracking.toUpperCase().startsWith('SPX') ? `https://spx.vn/track?${tracking}` : `https://www.google.com/search?q=${encodeURIComponent(tracking)}`)
    : ''
  const canPush = PUSHABLE.includes(order.status)
  const remaining = Number(order.total || 0) - Number(order.paidAmount || 0)

  // shipping.routes có thể là JSON string (cột RoutesJson) hoặc mảng → chuẩn hoá trước khi hiển thị.
  const routeList = (() => {
    const raw = shipping?.routes
    if (Array.isArray(raw)) return raw
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : []
      } catch {
        return []
      }
    }
    if (raw && typeof raw === 'object') return Object.values(raw)
    return []
  })()
  const routes = routeList.slice(-5).reverse()

  return (
    <div className="flex flex-col pb-24">
      {/* Header riêng giống prototype */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line/60 bg-appbg/95 px-4 py-2.5 backdrop-blur-md">
        <button type="button" onClick={() => navigate('orders')} className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-800">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <div className="text-center">
          <div className="tabular text-[14px] font-extrabold text-ink-900">{order.orderCode}</div>
          <div className="mt-0.5"><StatusPill status={order.statusLabel} /></div>
        </div>
        <button type="button" onClick={() => copy(order.orderCode)} className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-800">
          <Copy className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5 px-4 pt-3">
        {/* Khách hàng */}
        <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Khách hàng</span>
            <span className="text-[11.5px] font-semibold text-teal-700">{order.channel}</span>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[16px] font-bold text-ink-900">{order.customer}</div>
              <div className="tabular mt-0.5 text-[14px] font-semibold text-brand-600">{order.phone}</div>
            </div>
            {order.phone ? (
              <a href={`tel:${order.phone}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <PhoneCall className="h-4 w-4" />
              </a>
            ) : null}
          </div>
          <div className="flex items-start gap-2 border-t border-slate-100 pt-1 text-[12.5px] text-ink-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            <span>{order.address}</span>
          </div>
          {order.note ? <p className="rounded-xl bg-amber-50 p-2 text-[11.5px] text-amber-800">📝 {order.note}</p> : null}
        </div>

        {/* Sản phẩm */}
        <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Sản phẩm ({(order.items || []).length})</span>
            <span className="text-[11.5px] text-ink-500">Bảng giá chuẩn</span>
          </div>
          <div className="divide-y divide-slate-100">
            {(order.items || []).map((item) => (
              <div key={item.id || `${item.sku}-${item.name}`} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold text-ink-900">
                    <span>{item.name}</span>
                    {item.isGift ? <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-bold text-[#7C3AED]">Tặng</span> : null}
                  </div>
                  <div className="tabular text-[11.5px] text-ink-400">SKU: {item.sku} · {formatNumber(item.qty)} × {formatVND(item.price)}</div>
                </div>
                <div className="tabular shrink-0 text-[14px] font-bold text-ink-900">{formatVND(Number(item.qty || 0) * Number(item.price || 0))}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Thanh toán */}
        <div className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4 text-[13px] shadow-card">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-ink-400">Thanh toán</div>
          <div className="flex justify-between text-ink-600">
            <span>Tạm tính</span>
            <span className="tabular font-semibold text-ink-900">{formatVND(order.total)}</span>
          </div>
          <div className="flex justify-between text-ink-600">
            <span>Phí vận chuyển {Number(order.shippingFee || 0) === 0 ? '(Freeship)' : ''}</span>
            <span className="tabular font-semibold text-ink-900">{formatVND(order.shippingFee || 0)}</span>
          </div>
          {Number(order.discountAmount || 0) > 0 ? (
            <div className="flex justify-between text-ink-600">
              <span>Giảm giá</span>
              <span className="tabular font-semibold text-ink-900">-{formatVND(order.discountAmount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-ink-600">
            <span>Đã thanh toán ({order.paymentMethod || 'COD'})</span>
            <span className="tabular font-semibold text-[#16A34A]">{formatVND(order.paidAmount)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <span className="font-bold text-ink-900">Còn lại thu {order.paymentMethod || 'COD'}</span>
            <span className="tabular text-[18px] font-extrabold text-brand-600">{formatVND(Math.max(0, remaining))}</span>
          </div>
        </div>

        {/* Vận chuyển + hành trình */}
        <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Vận chuyển &amp; Lịch sử</span>
            <span className="text-[11.5px] font-bold text-teal-700">{order.carrier || 'Chưa chọn ĐVVC'}</span>
          </div>
          {tracking ? (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5 text-[13px]">
              <span className="tabular font-bold text-ink-800">{tracking}</span>
              <a href={trackingUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11.5px] font-bold text-brand-600">
                Tra cứu {tracking.toUpperCase().startsWith('SPX') ? 'SPX' : 'vận đơn'} <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <p className="text-[12px] text-ink-400">Chưa có mã vận đơn.</p>
          )}

          {shipping?.latestMessage ? (
            <div className="rounded-xl bg-teal-50 p-2.5 text-[12px] text-teal-800">
              <p className="font-bold">{shipping.statusName || shipping.statusCode} · {shipping.latestMessage}</p>
              <p className="mt-0.5 text-[11px] text-teal-700">{formatDateTime(shipping.latestAt)}</p>
            </div>
          ) : null}

          {routes.length > 0 ? (
            <div className="ml-1 space-y-3 border-l-2 border-brand-600/30 pl-2 text-[11.5px]">
              {routes.map((route, index) => (
                <div key={`${route.at}-${index}`} className="relative pl-3">
                  <span className={`absolute -left-[17px] top-1 h-2.5 w-2.5 rounded-full ${index === 0 ? 'bg-brand-600' : 'bg-slate-300'}`} />
                  <div className="font-bold text-ink-900">{route.message}</div>
                  <div className="text-ink-400">{formatDateTime(route.at)}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer 3 nút giống prototype */}
      <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-lg -translate-x-1/2 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur-md">
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => navigate(`order-edit/${orderId}`)} className="h-[44px] rounded-xl border border-line text-[13px] font-bold text-ink-800">
            Sửa đơn
          </button>
          <button type="button" onClick={() => setStatusOpen(true)} className="h-[44px] rounded-xl bg-teal-700 text-[13px] font-bold text-white">
            Đổi trạng thái
          </button>
          <button type="button" onClick={syncPos} disabled={busy || !canPush} className="h-[44px] rounded-xl bg-brand-600 text-[13px] font-bold text-white disabled:opacity-50">
            {canPush ? 'Đẩy POS' : 'Đã đẩy POS'}
          </button>
        </div>
        <button type="button" onClick={load} className="mt-1 flex w-full items-center justify-center gap-1 py-1 text-[11px] font-semibold text-ink-400">
          <RefreshCcw className="h-3 w-3" /> Tải lại
        </button>
      </div>

      <Sheet open={statusOpen} title="Đổi trạng thái đơn" onClose={() => setStatusOpen(false)}>
        <div className="grid grid-cols-2 gap-2">
          {ERP_STATUS.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              onClick={() => changeStatus(item.key)}
              className={`rounded-xl border p-2.5 text-left text-[12.5px] font-semibold ${
                order.status === item.key ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-800'
              }`}
            >
              {item.label}
              {order.status === item.key ? <CheckCircle2 className="ml-1 inline h-3.5 w-3.5 text-brand-600" /> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  )
}
