import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, FileText, Search } from 'lucide-react'
import { api, endpoints, absoluteUrl, getToken } from '../api/client.js'
import { Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatNumber, formatVND } from '../utils/format.js'

const TABS = [
  { key: '1', label: 'Hóa đơn nháp' },
  { key: '2', label: 'Đã xuất' },
  { key: '5', label: 'Hủy' }
]

export default function InvoicesScreen() {
  const toast = useToast()
  const [tab, setTab] = useState('1')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [publishingId, setPublishingId] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailItem, setDetailItem] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async (nextPage = 1) => {
    setLoading(true)
    setError('')
    try {
      const result = await api(endpoints.invoices({ invoiceStatus: tab, search: debounced, page: nextPage, pageSize: 20 }))
      setData(result)
      setPage(nextPage)
    } catch (err) {
      setError(err?.message || 'Không tải được hóa đơn.')
    } finally {
      setLoading(false)
    }
  }, [tab, debounced])

  useEffect(() => {
    load(1)
  }, [load])

  const publish = async (item) => {
    setPublishingId(item.id)
    try {
      const result = await api(`/api/erp/invoices/${item.id}/publish`, { method: 'POST' })
      toast(result?.message || 'Đã ký số & phát hành hóa đơn.', result?.ok === false ? 'warning' : 'success')
      await load(page)
    } catch (err) {
      toast(err?.payload?.message || err?.message || 'Không phát hành được hóa đơn.', 'error')
    } finally {
      setPublishingId('')
    }
  }

  const openPdf = async (item) => {
    // Danh sách trả canExport=false dù hóa đơn đã phát hành → chỉ chặn theo trạng thái thực tế.
    const statusCode = Number(item?.invoiceStatusCode ?? -1)
    if (!item?.id || statusCode < 2) {
      toast('Hóa đơn chưa phát hành nên chưa có PDF.', 'warning')
      return
    }
    try {
      // File PDF cần Authorization: Bearer (app mobile không dùng cookie) → tải blob rồi mở.
      const response = await fetch(absoluteUrl(endpoints.invoicePdf(item.id)), {
        headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
        credentials: 'include'
      })
      if (!response.ok) {
        const text = await response.text().catch(() => '')
        throw new Error(text || `HTTP ${response.status}`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const opened = window.open(url, '_blank')
      if (!opened) toast('Trình duyệt chặn tab mới — cho phép popup để xem PDF.', 'warning')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (error) {
      toast(error?.message || 'Không tải được file PDF hóa đơn.', 'error')
    }
  }

  /** Bấm mã đơn hàng để xem chi tiết hóa đơn của đơn đó. */
  const openInvoiceDetail = async (item) => {
    if (!item?.orderId) {
      toast('Không xác định được đơn hàng của hóa đơn này.', 'warning')
      return
    }
    setDetailOpen(true)
    setDetail(null)
    setDetailItem(item)
    setDetailLoading(true)
    try {
      setDetail(await api(`/api/erp/invoices/order/${item.orderId}`))
    } catch (err) {
      toast(err?.message || 'Không tải được chi tiết hóa đơn.', 'error')
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const detailOrder = detail?.order
  const detailInvoice = detail?.invoice
  const preview = detail?.invoicePreview

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-2">
      <ScreenHeader title="Hóa đơn điện tử" />

      <div className="grid grid-cols-3 rounded-full bg-slate-200/70 p-1 text-[12px] font-bold">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-full py-2 transition ${tab === item.key ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-600'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Số hóa đơn, khách, MST…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      {loading ? <Loading label="Đang tải hóa đơn…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => load(1)} /> : null}

      {!loading && !error && (data?.items || []).length === 0 ? (
        <Empty icon={FileText} title="Chưa có hóa đơn" description="Hóa đơn VAT tạo từ đơn hàng sẽ hiện ở đây." />
      ) : null}

      <div className="space-y-3">
        {(data?.items || []).map((item) => (
          <div key={item.id} className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openInvoiceDetail(item)}
                className="tabular truncate text-left text-[14px] font-extrabold text-teal-700 underline decoration-teal-300 underline-offset-2"
                title="Bấm để xem hóa đơn của đơn hàng này"
              >
                {item.orderCode || item.code || '—'}
              </button>
              <StatusPill status={item.invoiceStatus || 'Nháp'} />
            </div>
            <div className="text-[13px] font-bold leading-snug text-ink-800">
              {item.buyerLegalName || item.buyerDisplayName || item.customerName}
            </div>
            <div className="flex items-start justify-between gap-3">
              <div className="tabular min-w-0 text-[11.5px] text-ink-500">
                MST: {item.taxCode || '---'} · Ngày: {item.issued || item.invoiceDate || ''}
              </div>
              {item.invoiceNumber || item.kyhieuhoadon ? (
                <div className="shrink-0 text-right font-mono text-[10.5px] text-ink-600">
                  {item.invoiceNumber ? <p>Số HĐ: <span className="font-bold text-ink-900">{item.invoiceNumber}</span></p> : null}
                  {item.kyhieuhoadon ? <p>KH: <span className="font-bold text-ink-900">{item.kyhieuhoadon}</span></p> : null}
                </div>
              ) : null}
            </div>

            {Number(item.invoiceStatusCode) === 6 ? (
              <div className="flex items-center gap-2 rounded-xl bg-[#FEF3C7] p-2.5 text-[11.5px] font-semibold text-[#D97706]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Hóa đơn xuất không thành công — kiểm tra cấu hình M-Invoice.</span>
              </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2">
              <span className="tabular text-[16px] font-extrabold text-brand-600">{formatVND(item.amount)}</span>
              {tab === '1' ? (
                <button
                  type="button"
                  onClick={() => publish(item)}
                  disabled={publishingId === item.id}
                  className="rounded-xl bg-brand-600 px-3 py-1.5 text-[11.5px] font-bold text-white disabled:opacity-60"
                >
                  {publishingId === item.id ? 'Đang ký…' : 'Ký số & Phát hành'}
                </button>
              ) : (
                <button type="button" onClick={() => openPdf(item)} className="rounded-xl bg-slate-100 px-3 py-1.5 text-[11.5px] font-bold text-ink-800">
                  Tải PDF
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {data && data.total > (data.items || []).length ? (
        <button type="button" onClick={() => load(page + 1)} className="w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700">
          Tải thêm ({data.items.length}/{data.total})
        </button>
      ) : null}

      <Sheet open={detailOpen} title="Chi tiết hóa đơn" onClose={() => setDetailOpen(false)} full>
        {detailLoading ? <Loading label="Đang tải hóa đơn…" /> : detail ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3 text-[12px]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-extrabold text-ink-900">{detailOrder?.orderCode || detailOrder?.code}</p>
                  <p className="text-[11px] text-ink-500">{detailOrder?.customer || detailOrder?.customerName} · {detailOrder?.phone || ''}</p>
                </div>
                <StatusPill status={detailInvoice?.status || (tab === '2' ? 'Đã phát hành' : 'Hóa đơn nháp')} />
              </div>
              {detailInvoice?.invoiceNumber || detailInvoice?.kyhieuhoadon ? (
                <p className="mt-1 font-mono text-[10.5px] text-ink-600">
                  {detailInvoice?.kyhieuhoadon ? `KH ${detailInvoice.kyhieuhoadon}` : ''}
                  {detailInvoice?.invoiceNumber ? ` · Số HĐ ${detailInvoice.invoiceNumber}` : ''}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-line p-3">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">Người mua</p>
              <p className="text-[13px] font-bold text-ink-900">{detailInvoice?.buyerLegalName || detailInvoice?.buyerDisplayName || detail?.customer?.name || '—'}</p>
              <p className="text-[11.5px] text-ink-500">MST: {detailInvoice?.buyerTaxCode || detailOrder?.taxCode || '---'}</p>
              <p className="text-[11.5px] text-ink-500">{detailInvoice?.buyerAddressLine || detail?.customer?.address || ''}</p>
              {detailInvoice?.buyerEmail ? <p className="text-[11.5px] text-ink-500">{detailInvoice.buyerEmail}</p> : null}
            </div>

            <div className="space-y-1.5 rounded-xl border border-line p-3">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-ink-400">Dòng hàng</p>
              {(detailOrder?.items || []).filter((line) => line.willInvoice !== false).map((line) => (
                <div key={line.id || line.sku} className="flex items-start justify-between gap-2 text-[11.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-800">{line.invoiceName || line.name}</p>
                    <p className="text-[10.5px] text-ink-500">{line.sku} · {formatNumber(line.qty)} × {formatVND(line.price)}</p>
                  </div>
                  <span className="tabular shrink-0 font-bold text-ink-900">{formatVND(line.total ?? (Number(line.qty || 0) * Number(line.price || 0)))}</span>
                </div>
              ))}
              {(detailOrder?.items || []).length === 0 && (preview?.lines || []).length === 0 ? (
                <p className="text-[11.5px] text-ink-400">Chưa có dòng hàng.</p>
              ) : null}
            </div>

            <div className="space-y-1.5 rounded-xl bg-brand-50/60 p-3 text-[12px]">
              <div className="flex justify-between"><span className="text-ink-600">Tiền hàng (chưa VAT)</span><span className="tabular font-semibold">{formatVND(preview?.totalAmountWithoutVat ?? 0)}</span></div>
              <div className="flex justify-between"><span className="text-ink-600">Thuế VAT</span><span className="tabular font-semibold">{formatVND(preview?.vatAmount ?? 0)}</span></div>
              <div className="flex justify-between border-t border-brand-200 pt-1.5 text-[13px]"><span className="font-bold">Tổng thanh toán</span><span className="tabular font-extrabold text-brand-700">{formatVND(preview?.totalAmount ?? detailOrder?.totalAmount ?? 0)}</span></div>
              {(preview?.excluded || []).length > 0 ? (
                <p className="pt-1 text-[10.5px] text-amber-700">
                  {preview.excluded.length} dòng không xuất hóa đơn (sản phẩm không có hóa đơn đầu vào / quà tặng).
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (detailItem) openPdf(detailItem)
                  else toast('Hóa đơn chưa phát hành nên chưa có PDF.', 'warning')
                }}
                className="h-[44px] rounded-xl border border-line bg-white text-[12.5px] font-bold text-ink-800"
              >
                Tải PDF
              </button>
              <button type="button" onClick={() => setDetailOpen(false)} className="h-[44px] rounded-xl bg-brand-600 text-[12.5px] font-bold text-white">
                Đóng
              </button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
