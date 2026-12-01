import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, ExternalLink, Receipt, Search } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatDateTime, formatNumber, formatVND, monthKey } from '../utils/format.js'

const STATUS_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'Chờ duyệt', label: 'Chờ duyệt' },
  { key: 'Đã duyệt', label: 'Đã duyệt' },
  { key: 'Không duyệt', label: 'Không duyệt' },
  { key: 'Đã hủy', label: 'Đã hủy' }
]

function monthRange(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  const from = new Date(year, monthNumber - 1, 1)
  const to = new Date(year, monthNumber, 0)
  const pad = (value) => String(value).padStart(2, '0')
  const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return { from: iso(from), to: iso(to) }
}

function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthKey(new Date(year, monthNumber - 1 + delta, 1))
}

export default function ExpensesScreen() {
  const toast = useToast()
  const [month, setMonth] = useState(monthKey())
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async (nextPage = 1, append = false) => {
    if (nextPage === 1) setLoading(true)
    else setLoadingMore(true)
    setError('')
    try {
      const range = monthRange(month)
      const result = await api(endpoints.expenses({
        search: debounced || undefined,
        status: status || undefined,
        from: range.from,
        to: range.to,
        page: nextPage,
        pageSize: 20
      }))
      setData((previous) => (
        append && previous
          ? { ...result, items: [...(previous.items || []), ...(result.items || [])] }
          : result
      ))
      setPage(nextPage)
    } catch (err) {
      setError(err?.status === 403 ? 'Bạn không có quyền xem chi phí.' : err?.message || 'Không tải được danh sách chi phí.')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [debounced, status, month])

  useEffect(() => {
    load(1)
  }, [load])

  const [year, monthNumber] = month.split('-').map(Number)
  const items = data?.items || []

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <ScreenHeader
        title="Chi phí"
        subtitle={`Tháng ${monthNumber}/${year}`}
        right={
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-bold text-ink-600">‹</button>
            <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-bold text-ink-600">›</button>
          </div>
        }
      />

      <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-3">
        <div>
          <p className="text-[10.5px] font-semibold text-rose-700">Tổng chi trong kỳ</p>
          <p className="tabular text-[20px] font-extrabold text-rose-800">{formatVND(data?.summary?.totalAmount || 0)}</p>
        </div>
        <div className="text-right">
          <p className="text-[10.5px] text-rose-700">Số phiếu</p>
          <p className="tabular text-[16px] font-extrabold text-rose-800">{formatNumber(data?.summary?.count || data?.total || 0)}</p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã phiếu, nội dung, người lập…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key || 'all'}
            type="button"
            onClick={() => setStatus(tab.key)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold ${
              status === tab.key ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? <Loading label="Đang tải chi phí…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => load(1)} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty icon={Receipt} title="Chưa có phiếu chi" description="Phiếu chi trong tháng sẽ hiện ở đây." />
      ) : null}

      <div className="space-y-2.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelected(item)}
            className="w-full space-y-2 rounded-2xl border border-slate-100 bg-white p-3.5 text-left shadow-card"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-extrabold text-ink-900">{item.code || 'Phiếu chi'}</p>
                <p className="mt-0.5 line-clamp-2 text-[11.5px] text-ink-600">{item.content || item.reason || '(Không có nội dung)'}</p>
              </div>
              <StatusPill status={item.status || 'Chờ duyệt'} />
            </div>

            <div className="flex items-center justify-between text-[10.5px] text-ink-500">
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3 w-3" />
                {item.date || item.dateISO} · {item.proposer || '—'}
              </span>
              <span className="tabular text-[13px] font-extrabold text-ink-900">{formatVND(item.amount)}</span>
            </div>
            {item.accountName ? <p className="text-[10px] text-ink-400">Tài khoản: {item.accountName}</p> : null}
          </button>
        ))}
      </div>

      {data && (data.items || []).length < (data.total || 0) ? (
        <button type="button" onClick={() => load(page + 1, true)} disabled={loadingMore} className="w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700">
          {loadingMore ? 'Đang tải…' : 'Tải thêm'}
        </button>
      ) : null}

      <Sheet open={Boolean(selected)} title="Chi tiết phiếu chi" onClose={() => setSelected(null)} full>
        {selected ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-extrabold text-ink-900">{selected.code}</p>
                <StatusPill status={selected.status || 'Chờ duyệt'} />
              </div>
              <p className="mt-1 text-[12px] font-semibold text-ink-800">{selected.content || selected.reason}</p>
              <p className="tabular mt-1 text-[18px] font-extrabold text-rose-700">{formatVND(selected.amount)}</p>
              <p className="mt-1 text-[10.5px] text-ink-500">
                Ngày: {selected.date || selected.dateISO} · Người lập: {selected.proposer || '—'} · Bộ phận: {selected.department || '—'}
              </p>
              {selected.accountName ? <p className="text-[10.5px] text-ink-500">Tài khoản: {selected.accountName}</p> : null}
            </div>

            {selected.approvalSteps?.length ? (
              <div className="rounded-xl border border-line p-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">Quy trình duyệt</p>
                <div className="space-y-1.5">
                  {selected.approvalSteps.map((step) => (
                    <div key={step.order} className="flex items-center justify-between text-[11.5px]">
                      <span className="text-ink-600">{step.order}. {step.name || step.type}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${selected.approvalStep >= step.order ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {selected.approvalStep >= step.order ? 'Đã duyệt' : 'Chờ duyệt'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {(selected.approvalHistory || []).length ? (
              <div className="rounded-xl border border-line p-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">Lịch sử duyệt</p>
                {(selected.approvalHistory || []).slice(-6).map((history, index) => (
                  <div key={`${history.at}-${index}`} className="border-b border-slate-100 py-1 text-[10.5px] text-ink-600 last:border-0">
                    <span className="font-semibold text-ink-800">{history.byName || history.action || '—'}</span>
                    {' · '}{history.action || ''}{' · '}{formatDateTime(history.at)}
                    {history.note ? ` · ${history.note}` : ''}
                  </div>
                ))}
              </div>
            ) : null}

            {selected.attachmentUrl ? (
              <a href={selected.attachmentUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border border-line bg-white p-3 text-[11.5px] font-semibold text-brand-600">
                <span className="truncate">Tệp đính kèm: {selected.attachmentName || 'Xem tệp'}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            ) : null}

            {selected.rejectionReason ? (
              <p className="rounded-xl bg-red-50 p-3 text-[11px] text-red-700">Lý do từ chối: {selected.rejectionReason}</p>
            ) : null}

            <button type="button" onClick={() => setSelected(null)} className="w-full rounded-xl bg-slate-100 py-2.5 text-[12.5px] font-bold text-ink-700">
              Đóng
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
