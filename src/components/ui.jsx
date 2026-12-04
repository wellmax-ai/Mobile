import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { cls } from '../utils/format.js'
import { useSafeArea } from '../utils/safeArea.js'

export function Card({ className = '', children, onClick }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (event) => { if (event.key === 'Enter' || event.key === ' ') onClick(event) } : undefined}
      className={cls('w-full rounded-2xl bg-white p-4 shadow-card text-left', onClick ? 'cursor-pointer active:opacity-95' : '', className)}
    >
      {children}
    </div>
  )
}

export function SectionTitle({ children, action }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="text-[14px] font-bold text-ink-900">{children}</h2>
      {action}
    </div>
  )
}

const STATUS_MAP = {
  'Hoàn thành': ['#ECFDF5', '#16A34A'],
  'Đã phát hành': ['#ECFDF5', '#16A34A'],
  'Đã chốt': ['#ECFDF5', '#16A34A'],
  'Đã nhập kho': ['#ECFDF5', '#16A34A'],
  'Đã duyệt': ['#ECFDF5', '#16A34A'],
  'Đã xác nhận': ['#E0F2FE', '#0284C7'],
  'Đã đồng bộ ERP': ['#E0F2FE', '#0284C7'],
  'Đang vận chuyển': ['#E0F2FE', '#0284C7'],
  'Đã đồng bộ POS': ['#E0F2FE', '#0284C7'],
  'Đang giao': ['#E0F2FE', '#0284C7'],
  'Đã nhận': ['#E0F2FE', '#0284C7'],
  'Chưa xác nhận': ['#FEF3C7', '#D97706'],
  'Chờ duyệt': ['#FEF3C7', '#D97706'],
  'Chờ ký': ['#FEF3C7', '#D97706'],
  'Chờ duyệt chấm công': ['#FEF3C7', '#D97706'],
  'Hủy': ['#FEE2E2', '#DC2626'],
  'Hủy đơn': ['#FEE2E2', '#DC2626'],
  'Đã hủy': ['#FEE2E2', '#DC2626'],
  'Từ chối': ['#FEE2E2', '#DC2626'],
  'Hoàn hàng': ['#FEE2E2', '#DC2626'],
  'Đã nhận hoàn hàng': ['#FEE2E2', '#DC2626'],
  'Nháp': ['#F1F5F9', '#64748B']
}

export function StatusPill({ status, className = '' }) {
  const [bg, color] = STATUS_MAP[status] || STATUS_MAP['Nháp']
  return (
    <span
      className={cls('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-bold', className)}
      style={{ background: bg, color }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {status}
    </span>
  )
}

export function Loading({ label = 'Đang tải…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-ink-500">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand-600" />
      <span className="text-[13px]">{label}</span>
    </div>
  )
}

export function Empty({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {Icon ? <Icon className="h-10 w-10 text-ink-400" strokeWidth={1.5} /> : null}
      <p className="text-[14px] font-semibold text-ink-700">{title}</p>
      {description ? <p className="max-w-[260px] text-[12px] text-ink-500">{description}</p> : null}
      {action}
    </div>
  )
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-700">
      <p>{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 text-[12px] font-semibold text-white">
          Thử lại
        </button>
      ) : null}
    </div>
  )
}

export function Sheet({ open, title, onClose, children, full = false }) {
  const { bottom } = useSafeArea()
  useEffect(() => {
    if (!open) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-slate-900/40" onClick={onClose}>
      <div
        className={cls('animate-sheet w-full rounded-t-3xl bg-white shadow-xl', full ? 'h-[92%]' : 'max-h-[85%]')}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-300" />
          <button type="button" onClick={onClose} className="absolute right-3 rounded-full p-1.5 text-ink-500">
            <X className="h-5 w-5" />
          </button>
        </div>
        {title ? <div className="px-4 pt-3 text-[15px] font-bold text-ink-900">{title}</div> : null}
        <div
          className={cls('overflow-y-auto px-4 pt-3', full ? 'h-[calc(92%-56px)]' : 'max-h-[70vh]')}
          style={{ paddingBottom: Math.max(24, bottom + 12) }}
        >{children}</div>
      </div>
    </div>
  )
}

export function PrimaryButton({ children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={cls('h-12 w-full rounded-xl bg-brand-600 text-[14px] font-bold text-white shadow-sm disabled:opacity-50', className)}
      {...props}
    >
      {children}
    </button>
  )
}

export function GhostButton({ children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={cls('h-11 rounded-xl border border-line bg-white px-4 text-[13px] font-semibold text-ink-700', className)}
      {...props}
    >
      {children}
    </button>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      {label ? <span className="mb-1.5 block text-[13px] font-semibold text-ink-700">{label}</span> : null}
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] text-ink-500">{hint}</span> : null}
    </label>
  )
}

/**
 * Header riêng của từng màn (giống prototype): nút quay lại + tiêu đề + hành động bên phải.
 * Dùng cho các màn ẩn header mặc định của app shell.
 */
export function ScreenHeader({ title, subtitle, right, onBack, backLabel = 'Quay lại', className = '' }) {
  return (
    <div className={cls('flex items-center justify-between gap-2 border-b border-line/70 bg-appbg/95 px-4 py-2.5 backdrop-blur-md', className)}>
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label={backLabel}
          onClick={() => (onBack ? onBack() : window.history.back())}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-800"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="min-w-0">
          {title ? <p className="truncate text-[18px] font-bold leading-tight text-ink-900">{title}</p> : null}
          {subtitle ? <p className="mt-0.5 truncate text-[11.5px] text-ink-500">{subtitle}</p> : null}
        </div>
      </div>
      {right ? <div className="flex shrink-0 items-center gap-1.5">{right}</div> : null}
    </div>
  )
}

export const inputClass =
  'w-full rounded-xl border border-line bg-slate-50/70 px-3.5 py-3 text-[14px] font-medium text-ink-900 outline-none transition focus:border-brand-600 focus:bg-white'
