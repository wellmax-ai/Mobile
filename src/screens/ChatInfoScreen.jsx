import { useCallback, useEffect, useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Empty, Field, Loading, ScreenHeader, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatTime, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

function initials(name) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toUpperCase()
}

export default function ChatInfoScreen({ conversationId, kind = 'omni' }) {
  const { user } = useAuth()
  const toast = useToast()
  const [meta, setMeta] = useState(null)
  const [orders, setOrders] = useState(null)
  const [notes, setNotes] = useState([])
  const [noteText, setNoteText] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [pushing, setPushing] = useState('')

  const isOmni = kind === 'omni'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      if (isOmni) {
        const bootstrap = await api(endpoints.omniBootstrap(user.id)).catch(() => null)
        setMeta((bootstrap?.conversations || []).find((item) => item.id === conversationId) || null)
        const [orderData, noteData] = await Promise.all([
          api(endpoints.omniOrders(conversationId, { requesterId: user.id, pageSize: 10 })).catch(() => null),
          api(endpoints.omniNotes(conversationId, { requesterId: user.id })).catch(() => [])
        ])
        setOrders(orderData)
        setNotes(Array.isArray(noteData) ? noteData : [])
      } else {
        const channels = await api(endpoints.channels(user.id)).catch(() => [])
        setMeta((Array.isArray(channels) ? channels : []).find((item) => item.id === conversationId) || null)
        const orderData = await api(`/api/orders/channel/${conversationId}?requesterId=${user.id}&pageSize=6&page=1`).catch(() => null)
        setOrders(orderData ? { items: orderData.items, draftCount: orderData.draftCount, total: orderData.total, totalSpent: 0 } : null)
      }
    } finally {
      setLoading(false)
    }
  }, [conversationId, isOmni, user.id])

  useEffect(() => {
    load()
  }, [load])

  const addNote = async () => {
    if (!noteText.trim()) return
    setBusy(true)
    try {
      await api(endpoints.omniNotes(conversationId), { method: 'POST', body: { requesterId: user.id, content: noteText.trim() } })
      const list = await api(endpoints.omniNotes(conversationId, { requesterId: user.id })).catch(() => [])
      setNotes(Array.isArray(list) ? list : [])
      setNoteText('')
      toast('Đã thêm ghi chú.', 'success')
    } catch (error) {
      toast(error?.message || 'Không thêm được ghi chú.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const pushOrder = async (order) => {
    setPushing(order.id)
    try {
      const result = await api(endpoints.orderSyncPos(order.id, user.id), { method: 'PUT' })
      toast(result?.message || 'Đã đẩy đơn sang POS!', 'success')
      await load()
    } catch (error) {
      toast(error?.message || 'Không đẩy được đơn.', 'error')
    } finally {
      setPushing('')
    }
  }

  const deleteOrder = async (order) => {
    if (!window.confirm(`Xóa đơn ${order.code || order.orderCode}?`)) return
    setPushing(order.id)
    try {
      await api(`/api/orders/${order.id}?requesterId=${user.id}`, { method: 'DELETE' })
      toast('Đã xóa đơn.', 'success')
      await load()
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Không xóa được đơn.', 'error')
    } finally {
      setPushing('')
    }
  }

  if (loading) return <Loading label="Đang tải thông tin hội thoại…" />

  const draftItems = (orders?.items || []).filter((item) => {
    const code = Number(item.statusCode ?? -1)
    return code <= 1 || ['Draft', 'Ready', 'PendingApproval'].includes(item.status)
  })
  const title = meta?.name || 'Hội thoại'

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <ScreenHeader title="Thông tin hội thoại" />

      <div className="space-y-2 rounded-[20px] border border-slate-100 bg-white p-4 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-teal-700 text-[22px] font-extrabold text-white">
          {meta?.avatarUrl ? <img src={meta.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(title)}
        </div>
        <div className="text-[18px] font-bold text-ink-900">{title}</div>
        <div className="text-[11.5px] text-ink-500">
          {isOmni
            ? ({ zalo_personal: 'Zalo cá nhân', zalo_oa: 'Zalo OA', facebook: 'Facebook', tiktok: 'TikTok' }[String(meta?.channel || '').toLowerCase()] || meta?.channel)
            : 'Chat nội bộ'}
          {meta?.phone ? ` · ${meta.phone}` : ''}
          {meta?.assignees?.length ? ` · Phụ trách: ${meta.assignees.map((row) => row.name || row).join(', ')}` : ''}
        </div>
        {meta?.isGroup ? <p className="text-[11px] text-ink-400">Nhóm · {(meta.members || []).length || meta.membersCount || ''} thành viên</p> : null}
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-[14.5px] font-bold text-ink-900">Đơn nháp chưa đẩy POS ({draftItems.length})</h2>
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">Lọc: Chưa đẩy</span>
        </div>

        {draftItems.length === 0 ? (
          <Empty icon={ShoppingBag} title="Không có đơn nháp" description="Đơn AI bóc tách từ hội thoại sẽ hiện ở đây." />
        ) : (
          <div className="space-y-2">
            {draftItems.map((order) => (
              <div key={order.id} className="space-y-2 rounded-xl border border-line bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="tabular text-[12.5px] font-extrabold text-ink-900">{order.code || order.orderCode}</span>
                  <StatusPill status={order.statusLabel || order.status} />
                </div>
                <div className="text-[11.5px] text-ink-600">{order.customerName || order.customer} · {order.phone}</div>
                <div className="flex items-center justify-between pt-1">
                  <span className="tabular text-[14px] font-extrabold text-brand-600">{formatVND(order.totalAmount ?? order.total)}</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => navigate(`order/${order.id}`)} className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-bold">
                      Xem
                    </button>
                    {order.canEdit !== false ? (
                      <button type="button" onClick={() => navigate(`order-edit/${order.id}`)} className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-bold">
                        Sửa
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => pushOrder(order)}
                      disabled={pushing === order.id}
                      className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-60"
                    >
                      {pushing === order.id ? '…' : 'Đẩy POS'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOrder(order)}
                      disabled={pushing === order.id}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 disabled:opacity-60"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isOmni ? (
        <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
          <h2 className="text-[14.5px] font-bold text-ink-900">Ghi chú nội bộ</h2>
          {notes.map((note) => (
            <div key={note.id} className="rounded-xl border border-amber-200/60 bg-amber-50/70 p-3 text-[12px] text-ink-700">
              <p>{note.content}</p>
              <p className="mt-1 text-[10.5px] text-ink-500">{note.createdByName || ''} · {formatTime(note.createdAt ? new Date(note.createdAt) : null)}</p>
            </div>
          ))}
          {notes.length === 0 ? <p className="text-[11.5px] text-ink-400">Chưa có ghi chú.</p> : null}
          <Field label="">
            <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} rows={2} placeholder="Thêm ghi chú cho hội thoại…" className={inputClass} />
          </Field>
          <button type="button" onClick={addNote} disabled={busy || !noteText.trim()} className="w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700 disabled:opacity-50">
            Thêm ghi chú
          </button>
        </div>
      ) : null}
    </div>
  )
}
