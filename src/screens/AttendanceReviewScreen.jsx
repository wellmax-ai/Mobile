import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, MapPin, XCircle } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { Card, Empty, ErrorBox, Field, GhostButton, Loading, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatTime, monthKey } from '../utils/format.js'

function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthKey(new Date(year, monthNumber - 1 + delta, 1))
}

export default function AttendanceReviewScreen() {
  const toast = useToast()
  const [month, setMonth] = useState(monthKey())
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api(endpoints.attendancePending({ month, status: 'Pending' }))
      setItems(data?.items || [])
    } catch (err) {
      setError(err?.status === 403 ? 'Bạn không có quyền duyệt chấm công.' : err?.message || 'Không tải được danh sách.')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [month])

  useEffect(() => {
    load()
  }, [load])

  const review = async (approve) => {
    if (!selected) return
    setBusy(true)
    try {
      const result = await api(endpoints.attendanceReview(selected.id), { method: 'POST', body: { approve, note: note.trim() } })
      toast(result?.message || 'Đã xử lý.', 'success')
      setSelected(null)
      setNote('')
      await load()
    } catch (err) {
      toast(err?.message || 'Không xử lý được.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2 shadow-soft">
        <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="rounded-lg p-1.5 text-ink-600">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-[14px] font-bold text-ink-900">Tháng {month.split('-')[1]}/{month.split('-')[0]}</p>
        <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="rounded-lg p-1.5 text-ink-600">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {loading ? <Loading label="Đang tải lượt chờ duyệt…" /> : null}
      {error ? <ErrorBox message={error} onRetry={load} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty icon={CheckCircle2} title="Không có lượt chờ duyệt" description="Các lượt chấm công ngoài vùng sẽ hiện ở đây." />
      ) : null}

      <div className="space-y-2">
        {items.map((item) => (
          <Card key={item.id} onClick={() => { setSelected(item); setNote('') }}>
            <div className="flex items-start gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-[12px] font-bold text-brand-700">
                {(item.userName || 'NV').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-ink-900">{item.userName}</p>
                <p className="text-[11px] text-ink-500">{item.department || item.position || ''}</p>
                <p className="mt-1 text-[11.5px] text-ink-600">
                  {item.date} · Vào {formatTime(item.checkInAt) || '--:--'} {item.checkOutAt ? `· Ra ${formatTime(item.checkOutAt)}` : ''}
                </p>
              </div>
              <StatusPill status="Chờ duyệt chấm công" />
            </div>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-ink-500">
              <MapPin className="h-3.5 w-3.5" />
              <span>{item.punchReason || (item.checkInDistanceMeters != null ? `Cách ${item.checkInDistanceMeters}m` : 'Ngoài vùng')}</span>
            </div>
          </Card>
        ))}
      </div>

      <Sheet open={Boolean(selected)} title="Duyệt chấm công" onClose={() => setSelected(null)} full>
        {selected ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[13px] font-bold text-ink-900">{selected.userName}</p>
              <p className="text-[11.5px] text-ink-500">{selected.date} · {selected.symbol}</p>
              <p className="mt-1 text-[11.5px] text-ink-600">
                Vào {formatTime(selected.checkInAt) || '--:--'} {selected.checkOutAt ? `· Ra ${formatTime(selected.checkOutAt)}` : ''}
              </p>
              {selected.punchReason ? <p className="mt-1 text-[11.5px] text-amber-700">Lý do: {selected.punchReason}</p> : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {selected.checkInPhotoUrl ? (
                <div>
                  <p className="mb-1 text-[11px] text-ink-500">Ảnh check-in</p>
                  <img src={selected.checkInPhotoUrl} alt="Check-in" className="h-40 w-full rounded-xl object-cover" />
                </div>
              ) : null}
              {selected.checkOutPhotoUrl ? (
                <div>
                  <p className="mb-1 text-[11px] text-ink-500">Ảnh check-out</p>
                  <img src={selected.checkOutPhotoUrl} alt="Check-out" className="h-40 w-full rounded-xl object-cover" />
                </div>
              ) : null}
            </div>

            <Field label="Ghi chú duyệt (tuỳ chọn)">
              <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} className={inputClass} placeholder="VD: Đã xác nhận đi công tác" />
            </Field>

            <div className="flex gap-2">
              <GhostButton className="flex-1" onClick={() => review(false)} disabled={busy}>
                <span className="inline-flex items-center gap-1.5"><XCircle className="h-4 w-4 text-red-500" /> Từ chối</span>
              </GhostButton>
              <button
                type="button"
                onClick={() => review(true)}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-[13px] font-bold text-white disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" /> Duyệt
              </button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
