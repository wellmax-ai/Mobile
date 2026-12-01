export function formatNumber(value) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '0'
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function formatVND(value) {
  return `${formatNumber(value)}đ`
}

export function formatMillion(value) {
  const n = Number(value ?? 0)
  if (!n) return '0'
  if (Math.abs(n) >= 1000000) {
    const millions = n / 1000000
    const digits = Math.abs(millions) >= 100 ? 0 : 1
    const [intPart, decPart] = millions.toFixed(digits).split('.')
    return `${formatNumber(intPart)}${decPart && decPart !== '0' ? `.${decPart}` : ''}M`
  }
  return formatNumber(n)
}

export function formatPercent(value) {
  const n = Number(value ?? 0)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`
}

export function formatDate(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

export function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${formatDate(d)} ${formatTime(d)}`
}

export function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function todayISO(date = new Date()) {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

export function shiftDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function cls(...values) {
  return values.filter(Boolean).join(' ')
}

export const ERP_STATUS = [
  { key: 'unconfirmed', label: 'Chưa xác nhận' },
  { key: 'pending_approval', label: 'Chờ duyệt' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang vận chuyển' },
  { key: 'received', label: 'Đã nhận' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'returning', label: 'Hoàn hàng' },
  { key: 'returned', label: 'Đã nhận hoàn hàng' },
  { key: 'cancelled', label: 'Hủy đơn' }
]
