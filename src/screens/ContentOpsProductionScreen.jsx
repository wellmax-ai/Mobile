import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Clapperboard, ExternalLink, Loader2, Search } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { Empty, ErrorBox, Field, Loading, ScreenHeader, Sheet, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatDateTime, formatNumber, monthKey } from '../utils/format.js'

const STATUS_OPTIONS = [
  { key: '', label: 'Tất cả' },
  { key: 'ContentNotFinalized', label: 'Chưa chốt content' },
  { key: 'ContentFinalized', label: 'Đã chốt content' },
  { key: 'Shot', label: 'Đã quay' },
  { key: 'RoughCut', label: 'Đã cắt thô' },
  { key: 'Demo', label: 'Demo' },
  { key: 'Fixing', label: 'Đang sửa' },
  { key: 'Fixed', label: 'Đã sửa' },
  { key: 'PendingReview', label: 'Chờ duyệt' },
  { key: 'Final', label: 'Final' }
]

const EDIT_STATUS_OPTIONS = STATUS_OPTIONS.filter((option) => option.key)

const STATUS_TONE = {
  ContentNotFinalized: 'bg-slate-100 text-slate-600',
  ContentFinalized: 'bg-cyan-50 text-cyan-700',
  Shot: 'bg-purple-50 text-purple-700',
  RoughCut: 'bg-orange-50 text-orange-700',
  Demo: 'bg-violet-50 text-violet-700',
  Fixing: 'bg-amber-50 text-amber-700',
  Fixed: 'bg-emerald-50 text-emerald-700',
  PendingReview: 'bg-indigo-50 text-indigo-700',
  Final: 'bg-emerald-600 text-white'
}

function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthKey(new Date(year, monthNumber - 1 + delta, 1))
}

function formatDay(value) {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('vi-VN')
}

export default function ContentOpsProductionScreen() {
  const toast = useToast()
  const [month, setMonth] = useState(monthKey())
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(false)

  const [candidates, setCandidates] = useState({ staff: [], channels: [] })
  const [noteText, setNoteText] = useState('')
  const [noteHistory, setNoteHistory] = useState([])
  const [noteLoading, setNoteLoading] = useState(false)
  const [weekValue, setWeekValue] = useState('')
  const [monthValue, setMonthValue] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const [year, monthNumber] = month.split('-').map(Number)

  const load = useCallback(async (nextPage = 1, append = false) => {
    if (nextPage === 1) setLoading(true)
    else setLoadingMore(true)
    setError('')
    try {
      const result = await api(endpoints.videoProductions({
        month: monthNumber,
        year,
        editStatus: status || undefined,
        q: debounced || undefined,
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
      setError(err?.status === 403 ? 'Bạn không có quyền xem Tiến độ & Sản xuất video.' : err?.message || 'Không tải được dữ liệu sản xuất video.')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [monthNumber, year, status, debounced])

  useEffect(() => {
    load(1)
  }, [load])

  useEffect(() => {
    api(endpoints.videoProductionCandidates)
      .then((result) => setCandidates({ staff: result?.staff || [], channels: result?.channels || [] }))
      .catch(() => {})
  }, [])

  const openDetail = async (item) => {
    setSelected(item)
    setNoteText(item.note || '')
    setWeekValue(String(item.week || ''))
    setMonthValue(String(item.month || ''))
    setNoteHistory([])
    setNoteLoading(true)
    try {
      const result = await api(endpoints.videoProductionNoteHistory(item.id))
      setNoteHistory(result?.items || [])
    } catch {
      setNoteHistory([])
    } finally {
      setNoteLoading(false)
    }
  }

  const patch = async (payload, message, optimistic = {}) => {
    if (!selected) return
    setBusy(true)
    try {
      await api(endpoints.videoProductionPatch(selected.id), { method: 'PATCH', body: payload })
      const targetId = selected.id
      setSelected((previous) => (previous ? { ...previous, ...optimistic } : previous))
      setData((previous) => (
        previous
          ? { ...previous, items: (previous.items || []).map((row) => (row.id === targetId ? { ...row, ...optimistic } : row)) }
          : previous
      ))
      toast(message || 'Đã cập nhật.', 'success')
      load(page || 1, false)
    } catch (err) {
      toast(err?.message || 'Không cập nhật được.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const changeEditor = async (value) => {
    const staff = candidates.staff.find((user) => user.id === value)
    await patch(
      { editorId: value || '00000000-0000-0000-0000-000000000000' },
      staff ? `Đã đổi Editor: ${staff.name}.` : 'Đã bỏ gán Editor.',
      { editorId: staff?.id || null, editorName: staff?.name || '' }
    )
  }

  const changeContent = async (value) => {
    const staff = candidates.staff.find((user) => user.id === value)
    await patch(
      { contentCreatorId: value || '00000000-0000-0000-0000-000000000000' },
      staff ? `Đã đổi Content Creator: ${staff.name}.` : 'Đã bỏ gán Content Creator.',
      { contentCreatorId: staff?.id || null, contentCreatorName: staff?.name || '' }
    )
  }

  const changeChannel = async (value) => {
    const channel = candidates.channels.find((item) => item.id === value)
    await patch(
      { channelId: value || '00000000-0000-0000-0000-000000000000' },
      channel ? `Đã đổi kênh video: ${channel.name}.` : 'Đã bỏ gán kênh video.',
      { channelId: channel?.id || null, channelName: channel?.name || '' }
    )
  }

  const changeEditStatus = async (value) => {
    const option = EDIT_STATUS_OPTIONS.find((item) => item.key === value)
    await patch(
      { editStatus: value },
      `Đã chuyển sang ${option?.label || value}.`,
      { editStatus: value, editStatusLabel: option?.label || value }
    )
  }

  const changePublishStatus = async (value) => {
    await patch(
      { publishStatus: value },
      value === 'Published' ? 'Đã đánh dấu đã đăng.' : 'Đã chuyển về chưa đăng.',
      { publishStatus: value, publishStatusLabel: value === 'Published' ? 'Đã đăng' : 'Chưa đăng' }
    )
  }

  const saveNote = async () => {
    if (!selected) return
    await patch({ note: noteText }, 'Đã lưu note file dựng.', { note: noteText })
    try {
      const result = await api(endpoints.videoProductionNoteHistory(selected.id))
      setNoteHistory(result?.items || [])
    } catch {
      /* bỏ qua */
    }
  }

  const saveWeekMonth = async () => {
    const week = Number(weekValue)
    const monthOf = Number(monthValue)
    const payload = {}
    const optimistic = {}
    if (week >= 1 && week <= 53) {
      payload.weekOverride = week
      optimistic.weekOverride = week
      optimistic.weekLabel = `Tuần ${week}`
    }
    if (monthOf >= 1 && monthOf <= 12) {
      payload.monthOverride = monthOf
      optimistic.monthOverride = monthOf
      optimistic.monthLabel = `Tháng ${monthOf}`
    }
    if (Object.keys(payload).length === 0) {
      toast('Nhập tuần (1–53) hoặc tháng (1–12) cần đổi.', 'warning')
      return
    }
    await patch(payload, 'Đã cập nhật tuần/tháng.', optimistic)
  }

  const kpi = data?.kpi
  const items = data?.items || []
  const canChange = selected?.canChange !== false

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <ScreenHeader
        title="Tiến độ & Sản xuất video"
        subtitle={`Tháng ${monthNumber}/${year}`}
        right={
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-bold text-ink-600">‹</button>
            <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-bold text-ink-600">›</button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5">
          <p className="text-[10.5px] font-semibold text-sky-700">Tổng video</p>
          <p className="tabular text-[18px] font-extrabold text-sky-800">{formatNumber(kpi?.total)}</p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-2.5">
          <p className="text-[10.5px] font-semibold text-indigo-700">Đang dựng / xử lý</p>
          <p className="tabular text-[18px] font-extrabold text-indigo-800">{formatNumber(kpi?.drafting)}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
          <p className="text-[10.5px] font-semibold text-amber-700">Chờ duyệt / sửa</p>
          <p className="tabular text-[18px] font-extrabold text-amber-800">{formatNumber(kpi?.review)}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
          <p className="text-[10.5px] font-semibold text-emerald-700">Hoàn thành (Final)</p>
          <p className="tabular text-[18px] font-extrabold text-emerald-800">
            {formatNumber(kpi?.final)}
            <span className="ml-1 text-[10px] font-semibold text-emerald-600">· {Number(kpi?.completionRate || 0).toFixed(0)}%</span>
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tên video / link…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={`${inputClass} h-[42px] py-0 text-[12px] font-semibold`}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.key || 'all'} value={option.key}>
                {option.label}
                {option.key && data?.statusCounts?.[option.key] != null ? ` (${data.statusCounts[option.key]})` : ''}
              </option>
            ))}
          </select>
        </div>
        <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-2 text-[10.5px] font-bold text-ink-600">
          {formatNumber(data?.total)} video
        </span>
      </div>

      {loading ? <Loading label="Đang tải tiến độ sản xuất…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => load(1)} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty icon={Clapperboard} title="Chưa có video" description="Kịch bản đã duyệt sẽ tự tạo dòng sản xuất tại đây." />
      ) : null}

      <div className="space-y-2.5">
        {items.map((item) => (
          <button key={item.id} type="button" onClick={() => openDetail(item)} className="w-full space-y-2 rounded-2xl border border-slate-100 bg-white p-3.5 text-left shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-ink-900">{item.videoTitle || '(Chưa có tên video)'}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-ink-500">
                  <CalendarDays className="h-3 w-3" />
                  {formatDay(item.productionDate)}
                  {item.channelName ? ` · ${item.channelName}` : ' · Chưa gán kênh'}
                  {` · ${item.weekLabel || ''} ${item.monthLabel || ''}`.trimEnd()}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_TONE[item.editStatus] || 'bg-slate-100 text-slate-600'}`}>
                {item.editStatusLabel || item.editStatus}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {item.category ? <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-ink-600">{item.category}</span> : null}
              {item.editorName ? <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">Editor: {item.editorName}</span> : null}
              {item.contentCreatorName ? <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">Content: {item.contentCreatorName}</span> : null}
              <span className={`rounded-full px-2 py-0.5 font-semibold ${item.publishStatus === 'Published' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                {item.publishStatusLabel || 'Chưa đăng'}
              </span>
            </div>

            {item.note ? <p className="line-clamp-2 rounded-lg bg-amber-50 p-2 text-[10.5px] text-amber-800">{item.note}</p> : null}
            {item.videoLink ? (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand-600">
                Mở link video <ExternalLink className="h-3 w-3" />
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {data && (data.items || []).length < (data.total || 0) ? (
        <button type="button" onClick={() => load(page + 1, true)} disabled={loadingMore} className="w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700">
          {loadingMore ? 'Đang tải…' : 'Tải thêm'}
        </button>
      ) : null}

      <Sheet open={Boolean(selected)} title="Cập nhật sản xuất video" onClose={() => setSelected(null)} full>
        {selected ? (
          <div className="space-y-3">
            <div className="space-y-1.5 rounded-xl bg-slate-50 p-3">
              <p className="text-[13px] font-bold text-ink-900">{selected.videoTitle}</p>
              <div className="grid grid-cols-2 gap-y-1 text-[11px] text-ink-600">
                <p><span className="text-ink-400">Ngày dựng:</span> {formatDay(selected.productionDate)}</p>
                <p><span className="text-ink-400">Kênh video:</span> {selected.channelName || '—'}</p>
                <p><span className="text-ink-400">Tuần:</span> {selected.weekLabel || '—'}</p>
                <p><span className="text-ink-400">Tháng:</span> {selected.monthLabel || '—'}</p>
                <p><span className="text-ink-400">Phân loại:</span> {selected.category || '—'}</p>
                <p><span className="text-ink-400">Đăng:</span> {selected.publishStatusLabel || 'Chưa đăng'}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1 text-[10.5px]">
                <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-sky-700">Editor: {selected.editorName || '—'}</span>
                <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-violet-700">Content: {selected.contentCreatorName || '—'}</span>
                <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[selected.editStatus] || 'bg-slate-100 text-slate-600'}`}>
                  {selected.editStatusLabel || selected.editStatus}
                </span>
              </div>
              {selected.videoLink ? (
                <a href={selected.videoLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600">
                  Mở link video <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Editor">
                <select
                  value={selected.editorId || ''}
                  disabled={busy || !canChange}
                  onChange={(event) => changeEditor(event.target.value)}
                  className={`${inputClass} py-2`}
                >
                  <option value="">— Chọn Editor —</option>
                  {candidates.staff.map((user) => (
                    <option key={user.id} value={user.id}>{user.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Content Creator">
                <select
                  value={selected.contentCreatorId || ''}
                  disabled={busy || !canChange}
                  onChange={(event) => changeContent(event.target.value)}
                  className={`${inputClass} py-2`}
                >
                  <option value="">— Chọn Content —</option>
                  {candidates.staff.map((user) => (
                    <option key={user.id} value={user.id}>{user.name}</option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Kênh video">
              <select
                value={selected.channelId || ''}
                disabled={busy || !canChange}
                onChange={(event) => changeChannel(event.target.value)}
                className={`${inputClass} py-2`}
              >
                <option value="">— Chọn kênh —</option>
                {candidates.channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>{channel.name}</option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Trạng thái dựng">
                <select
                  value={selected.editStatus || ''}
                  disabled={busy || !canChange}
                  onChange={(event) => changeEditStatus(event.target.value)}
                  className={`${inputClass} py-2`}
                >
                  {EDIT_STATUS_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>{option.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Trạng thái đăng">
                <select
                  value={selected.publishStatus || 'NotPublished'}
                  disabled={busy || !canChange}
                  onChange={(event) => changePublishStatus(event.target.value)}
                  className={`${inputClass} py-2`}
                >
                  <option value="NotPublished">Chưa đăng</option>
                  <option value="Published">Đã đăng</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Tuần (ghi đè)">
                <input
                  type="number"
                  min="1"
                  max="53"
                  value={weekValue}
                  disabled={busy || !canChange}
                  onChange={(event) => setWeekValue(event.target.value)}
                  className={`${inputClass} py-2`}
                  placeholder={selected.weekLabel || 'Tuần'}
                />
              </Field>
              <Field label="Tháng (ghi đè)">
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={monthValue}
                  disabled={busy || !canChange}
                  onChange={(event) => setMonthValue(event.target.value)}
                  className={`${inputClass} py-2`}
                  placeholder={selected.monthLabel || 'Tháng'}
                />
              </Field>
            </div>
            <p className="text-[10.5px] text-ink-500">
              Hệ thống tự tính {selected.weekLabel || 'tuần'} · {selected.monthLabel || 'tháng'} theo ngày dựng; chỉ nhập khi cần ghi đè.
            </p>
            <button
              type="button"
              onClick={saveWeekMonth}
              disabled={busy || !canChange}
              className="w-full rounded-xl border border-line bg-white py-2 text-[11.5px] font-bold text-ink-700 disabled:opacity-50"
            >
              Lưu tuần/tháng
            </button>

            <div className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-500">Note file dựng</p>
                {noteHistory.length > 0 ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-ink-600">{noteHistory.length} lần cập nhật</span>
                ) : null}
              </div>
              <textarea
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
                rows={3}
                placeholder="VD: Cắt thô xong, cần bổ sung cảnh mở đầu…"
                className={inputClass}
              />
              <button
                type="button"
                onClick={saveNote}
                disabled={busy || !canChange || noteText === (selected.note || '')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-[12px] font-bold text-white disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {busy ? 'Đang lưu…' : selected.note ? 'Cập nhật note' : 'Tạo note'}
              </button>
              {noteHistory.length > 0 ? (
                <div className="max-h-64 space-y-1 overflow-y-auto border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase text-ink-400">Lịch sử note</p>
                  {noteHistory.map((log) => (
                    <div key={log.id} className="rounded-lg bg-slate-50 p-2 text-[10.5px] text-ink-600">
                      <p className="font-semibold text-ink-800">
                        {log.actionLabel} · {log.actorName || '—'} · {formatDateTime(log.createdAt)}
                      </p>
                      {log.action === 'Updated' && log.oldNote ? (
                        <p className="mt-0.5 whitespace-pre-wrap text-rose-600 line-through">{log.oldNote}</p>
                      ) : null}
                      {log.newNote ? <p className="mt-0.5 whitespace-pre-wrap text-ink-700">{log.newNote}</p> : null}
                    </div>
                  ))}
                </div>
              ) : noteLoading ? (
                <p className="text-[10.5px] text-ink-400">Đang tải lịch sử note…</p>
              ) : (
                <p className="text-[10.5px] text-ink-400">Chưa có note nào.</p>
              )}
            </div>

            <button type="button" onClick={() => setSelected(null)} className="w-full rounded-xl bg-slate-100 py-2.5 text-[12.5px] font-bold text-ink-700">
              Đóng
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
