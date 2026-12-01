import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, MessageSquareWarning } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Empty, Field, Loading, PrimaryButton, ScreenHeader, SectionTitle, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatNumber, formatTime, monthKey } from '../utils/format.js'

const SYMBOLS = {
  X: { label: 'Đủ công', color: '#16A34A', bg: '#ECFDF5' },
  'X/2': { label: 'Nửa công', color: '#0284C7', bg: '#E0F2FE' },
  M: { label: 'Đi muộn', color: '#D97706', bg: '#FEF3C7' },
  P: { label: 'Nghỉ phép', color: '#7C3AED', bg: '#F3E8FF' },
  N: { label: 'Nghỉ (trừ lương)', color: '#DC2626', bg: '#FEE2E2' },
  NL: { label: 'Nghỉ lễ', color: '#0F766E', bg: '#CCFBF1' },
  TC: { label: 'Tăng ca', color: '#1D6374', bg: '#EFF8FA' },
  OL: { label: 'Làm online', color: '#475569', bg: '#F1F5F9' }
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(year, monthNumber - 1 + delta, 1)
  return monthKey(date)
}

export default function AttendanceCalendarScreen({ initialMonth = '' }) {
  const { user } = useAuth()
  const toast = useToast()
  const [month, setMonth] = useState(initialMonth || monthKey())
  const [data, setData] = useState(null)
  const [feedbackByDate, setFeedbackByDate] = useState({})
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [monthData, self] = await Promise.all([
        api(endpoints.attendanceMonth(month)).catch(() => null),
        api(endpoints.selfAttendance({ requesterId: user.id, month })).catch(() => null)
      ])

      if (!monthData) {
        // Tài khoản không thuộc diện chấm công mobile → dùng dữ liệu dashboard cá nhân.
        const days = (self?.days || []).map((day) => ({
          date: day.date,
          day: day.day,
          symbol: day.symbol,
          note: day.note,
          checkInAt: null,
          checkOutAt: null,
          punchStatus: null
        }))
        setData({ month, days, summary: self?.summary || null })
      } else {
        setData(monthData)
      }

      const map = {}
      for (const day of self?.days || []) if (day.feedback) map[day.date] = day.feedback
      setFeedbackByDate(map)
    } catch (error) {
      toast(error?.message || 'Không tải được lịch chấm công.', 'error')
    } finally {
      setLoading(false)
    }
  }, [month, user.id, toast])

  useEffect(() => {
    load()
  }, [load])

  const grid = useMemo(() => {
    if (!data) return []
    const [year, monthNumber] = data.month.split('-').map(Number)
    const first = new Date(year, monthNumber - 1, 1)
    const offset = (first.getDay() + 6) % 7
    const daysInMonth = new Date(year, monthNumber, 0).getDate()
    const cells = Array.from({ length: offset }, () => null)
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${data.month}-${String(day).padStart(2, '0')}`
      const record = (data.days || []).find((item) => item.date === iso)
      cells.push({ day, iso, record, weekday: new Date(year, monthNumber - 1, day).getDay() })
    }
    return cells
  }, [data])

  const sendFeedback = async () => {
    if (!selected || !note.trim()) return
    setSending(true)
    try {
      const result = await api(endpoints.selfAttendanceFeedback, {
        method: 'POST',
        body: { requesterId: user.id, date: selected.iso, note: note.trim() }
      })
      toast(result?.message || 'Đã gửi góp ý.', 'success')
      setNote('')
      setSelected(null)
      await load()
    } catch (error) {
      toast(error?.message || 'Không gửi được góp ý.', 'error')
    } finally {
      setSending(false)
    }
  }

  const summary = data?.summary

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <ScreenHeader
        title="Lịch chấm công"
        right={<span className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-bold text-ink-900">Tháng {month.split('-')[1]}/{month.split('-')[0]}</span>}
      />
      <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2 shadow-soft">
        <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="rounded-lg p-1.5 text-ink-600">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-[14px] font-bold text-ink-900">Tháng {month.split('-')[1]}/{month.split('-')[0]}</p>
        <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="rounded-lg p-1.5 text-ink-600">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {loading ? <Loading label="Đang tải bảng công…" /> : null}

      {!loading && data ? (
        <Card>
          <div className="mb-1 grid grid-cols-7 text-center">
            {WEEKDAYS.map((label) => (
              <span key={label} className="py-1 text-[11px] font-bold text-ink-500">{label}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {grid.map((cell, index) => {
              if (!cell) return <div key={`empty-${index}`} />
              const symbol = cell.record?.symbol || ''
              const config = SYMBOLS[symbol]
              const isSunday = cell.weekday === 0
              const today = new Date().toISOString().slice(0, 10) === cell.iso
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelected(cell)
                    setNote('')
                  }}
                  className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl border ${
                    today ? 'border-brand-500' : 'border-transparent'
                  } ${isSunday ? 'bg-slate-100' : 'bg-white'}`}
                >
                  <span className={`text-[11.5px] font-semibold ${isSunday ? 'text-ink-400' : 'text-ink-700'}`}>{cell.day}</span>
                  {symbol ? (
                    <span
                      className="rounded px-1 text-[9.5px] font-bold leading-4"
                      style={{ background: config?.bg || '#F1F5F9', color: config?.color || '#64748B' }}
                    >
                      {symbol}
                    </span>
                  ) : (
                    <span className="h-4" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(SYMBOLS).map(([symbol, config]) => (
              <span key={symbol} className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: config.bg, color: config.color }}>
                {symbol} · {config.label}
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      {summary ? (
        <Card>
          <SectionTitle>Tổng hợp tháng</SectionTitle>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Ngày công', summary.workDays ?? summary.presentDays],
              ['Đi muộn', summary.lateCount],
              ['Nghỉ phép', summary.leaveDays ?? summary.paidLeaveDays],
              ['Nghỉ lễ', summary.holidayDays],
              ['Nghỉ (trừ lương)', summary.unpaidDays],
              ['Tăng ca (h)', Number(summary.overtimeWeekday ?? summary.overtimeHours ?? 0) + Number(summary.overtimeWeekend ?? 0)]
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 py-2">
                <p className="tabular text-[14px] font-bold text-ink-900">{formatNumber(value)}</p>
                <p className="text-[10.5px] text-ink-500">{label}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Sheet open={Boolean(selected)} title={selected ? `Ngày ${selected.day}/${month.split('-')[1]}/${month.split('-')[0]}` : ''} onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <StatusPill status={selected.record?.punchStatus === 'Pending' ? 'Chờ duyệt chấm công' : selected.record?.punchStatus === 'Rejected' ? 'Từ chối' : 'Đã duyệt'} />
              <span className="text-[12px] font-bold text-ink-900">{selected.record?.symbol || '—'}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <p className="text-[10.5px] text-ink-500">Giờ vào</p>
                <p className="font-bold text-ink-900">{formatTime(selected.record?.checkInAt) || '--:--'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <p className="text-[10.5px] text-ink-500">Giờ ra</p>
                <p className="font-bold text-ink-900">{formatTime(selected.record?.checkOutAt) || '--:--'}</p>
              </div>
            </div>

            {selected.record?.checkInPhotoUrl || selected.record?.checkOutPhotoUrl ? (
              <div className="grid grid-cols-2 gap-2">
                {selected.record?.checkInPhotoUrl ? (
                  <img src={selected.record.checkInPhotoUrl} alt="Check-in" className="h-28 w-full rounded-xl object-cover" />
                ) : null}
                {selected.record?.checkOutPhotoUrl ? (
                  <img src={selected.record.checkOutPhotoUrl} alt="Check-out" className="h-28 w-full rounded-xl object-cover" />
                ) : null}
              </div>
            ) : null}

            {selected.record?.note ? <p className="rounded-xl bg-slate-50 p-2.5 text-[11.5px] text-ink-600">{selected.record.note}</p> : null}
            {feedbackByDate[selected.iso] ? (
              <p className="rounded-xl bg-brand-50 p-2.5 text-[11.5px] text-brand-800">
                Góp ý đã gửi: {feedbackByDate[selected.iso].note}
              </p>
            ) : null}

            <Field label="Gửi góp ý / giải trình">
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                placeholder="VD: Hôm nay đi công tác nên check-out ngoài vùng…"
                className={inputClass}
              />
            </Field>
            <PrimaryButton onClick={sendFeedback} disabled={sending || !note.trim()}>
              <span className="inline-flex items-center justify-center gap-2">
                <MessageSquareWarning className="h-4 w-4" />
                {sending ? 'Đang gửi…' : 'Gửi góp ý cho quản lý'}
              </span>
            </PrimaryButton>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
