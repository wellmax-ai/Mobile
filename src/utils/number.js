/** Tiện ích cho input số: chỉ giữ chữ số + tự phân cách hàng nghìn bằng dấu chấm. */

export function digitsOnly(value) {
  return String(value ?? '').replace(/\D/g, '')
}

export function groupDigits(value) {
  const digits = digitsOnly(value)
  if (!digits) return ''
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Đọc lại số từ chuỗi đã phân cách ("1.340.000" → 1340000). */
export function parseGroupedNumber(value) {
  const digits = digitsOnly(value)
  return digits ? Number(digits) : 0
}
