import { formatVND } from '../../utils/format.js'

/** Thẻ đơn nháp AI hiển thị ngay dưới tin nhắn AI (giống prototype). */
export default function AiDraftCard({ aiDraft, busy, onPush, onOrders, onDelete }) {
  if (!aiDraft) return null
  const totalText = typeof aiDraft.total === 'string' ? aiDraft.total : formatVND(aiDraft.total)

  return (
    <div className="w-full space-y-2.5 rounded-2xl border-2 border-brand-600/40 bg-white p-3.5 shadow-card">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10.5px] font-extrabold text-[#7C3AED]">
          Đơn nháp AI · Tin cậy {aiDraft.confidence || 0}%
        </span>
        <span className="tabular text-[11px] font-bold text-ink-500">{aiDraft.code || ''}</span>
      </div>

      <div className="space-y-0.5 text-[12.5px]">
        <div className="font-bold text-ink-900">
          {aiDraft.customerName || 'Khách'} · <span className="tabular text-teal-700">{aiDraft.phone || ''}</span>
        </div>
        {aiDraft.address ? <div className="text-[11px] text-ink-500">{aiDraft.address}</div> : null}
      </div>

      {(aiDraft.items || []).length > 0 ? (
        <div className="space-y-1 rounded-xl bg-slate-50 p-2.5 text-[11.5px] text-ink-700">
          {(aiDraft.items || []).map((item) => (
            <div key={`${item.name}-${item.qty}`}>• {item.qty}× {item.name} — {item.price}</div>
          ))}
        </div>
      ) : null}

      {aiDraft.needsReview ? (
        <div className="flex items-start gap-1.5 rounded-xl bg-[#FEF3C7] p-2 text-[11px] font-medium text-[#D97706]">
          <span>⚠️</span>
          <span>Đơn cần kiểm tra lại thông tin trước khi đẩy POS.</span>
        </div>
      ) : null}

      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[11.5px] text-ink-500">Tổng tạm tính:</span>
        <span className="tabular text-[17px] font-extrabold text-brand-600">{totalText}</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={onPush}
          disabled={busy || aiDraft.status === 'synced'}
          className={`col-span-2 flex h-[40px] items-center justify-center gap-1 rounded-xl text-[12px] font-bold text-white ${aiDraft.status === 'synced' ? 'bg-[#16A34A]' : 'bg-brand-600'} disabled:opacity-70`}
        >
          {aiDraft.status === 'synced' ? 'Đã đẩy POS ✓' : 'Đẩy Sang POS'}
        </button>
        <button type="button" onClick={onOrders} className="h-[40px] rounded-xl border border-line bg-slate-50 text-[11.5px] font-bold text-ink-800">
          Xem/Sửa
        </button>
        <button type="button" onClick={onDelete} disabled={busy} className="h-[40px] rounded-xl border border-red-200 bg-red-50 text-[11.5px] font-bold text-red-600 disabled:opacity-60">
          Xóa
        </button>
      </div>
    </div>
  )
}
